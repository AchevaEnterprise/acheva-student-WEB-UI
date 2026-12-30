import { TitleCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  OnInit,
  signal,
} from '@angular/core';
import { MatBadgeModule } from '@angular/material/badge';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { MatDialog } from '@angular/material/dialog';
import { MatMenuModule } from '@angular/material/menu';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { filter } from 'rxjs';
import { ImageFallbackDirective } from '../../core/directives/image-fallback.directive';
import { INotification } from '../../core/models/notification.model';
import { AppState } from '../../core/store/app.state';
import { loadNotification } from '../../core/store/notification/notification.action';
import { notificationSelector } from '../../core/store/notification/notification.selector';
import { UtilityService } from '../../core/utility/utility.service';
import { AuthenticationService } from '../../features/auth/services/auth.service';
import { Notification } from '../../shared/notification/notification';
import { Svg } from '../../shared/svg/svg';
import { ViewportService } from '../../core/services/viewport';
import { MoreSheet } from '../more-sheet/more-sheet';
import { keepFresh } from '../../core/live-data';

@Component({
  selector: 'app-tool-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatBadgeModule, MatMenuModule, ImageFallbackDirective, Svg, TitleCasePipe],
  templateUrl: './tool-bar.html',
  styleUrl: './tool-bar.scss',
})
export class ToolBar implements OnInit {
  private readonly authService = inject(AuthenticationService);
  private readonly utilityService = inject(UtilityService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly store = inject(Store<AppState>);

  private readonly sheet = inject(MatBottomSheet);
  private readonly viewport = inject(ViewportService);

  /** The phone's one-row bar (2026-11-30). */
  readonly compact = input(false);

  activeAccount = this.authService.activeAccount;
  readonly initial = computed(() =>
    (this.activeAccount()?.fullName ?? 'S').trim().charAt(0).toUpperCase()
  );

  /** On a page beneath another (a breadcrumb trail), the way back to it. */
  readonly backLink = computed(() => {
    const trail = this.breadcrumbs();
    return [...trail].reverse().find((crumb, index) => index > 0 && crumb.link)?.link ?? null;
  });

  pageTitle = signal<string>('');
  breadcrumbs = signal<{ label: string; link?: string }[]>([]);
  badgeCount = signal<string>(this.utilityService.formatCount(0));
  notifications = signal<INotification[]>([]);
  unreadCount = signal<number>(0);

  constructor() {
    // Read once now: the phone's bar is created after the first navigation
    // has already finished, so it would otherwise start with no title.
    this.readRouteData();
    this.router.events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe({
      next: () => this.readRouteData(),
    });
    keepFresh(() => this.store.dispatch(loadNotification()));
  }

  private readRouteData(): void {
    let currentRoute = this.route;
    while (currentRoute.firstChild) currentRoute = currentRoute.firstChild;

    const data = currentRoute.snapshot.data;
    this.pageTitle.set(data['title'] ?? '');
    this.breadcrumbs.set(data['breadcrumbs'] ?? []);
  }

  ngOnInit(): void {
    this.loadNotifications();
  }

  openNotification() {
    // A phone gets the whole screen; a desktop a panel on the right.
    const phone = this.viewport.isMobile();
    this.dialog.open(Notification, {
      width: phone ? '100vw' : '30%',
      maxWidth: phone ? '100vw' : undefined,
      height: phone ? '100dvh' : '98%',
      position: phone ? undefined : { right: '10px' },
      panelClass: phone ? 'full-screen-dialog' : undefined,
      data: {
        notifications: this.notifications(),
      },
    });
  }

  openAccount() {
    this.sheet.open(MoreSheet, { panelClass: 'more-sheet-panel', ariaLabel: 'Account and more' });
  }

  private loadNotifications() {
    this.store.dispatch(loadNotification());
    this.store.select(notificationSelector).subscribe({
      next: (notifications) => {
        this.notifications.set(notifications);

        const unreadNotifications = notifications.filter(
          (n: INotification) => n.status === 'UNREAD'
        ).length;
        this.unreadCount.set(unreadNotifications);
        this.badgeCount.set(unreadNotifications > 0 ? unreadNotifications.toString() : '');
      },
      error: () => {
        this.badgeCount.set('');
      },
    });
  }

  navigateTo(link: string) {
    this.router.navigate([link]);
  }
}

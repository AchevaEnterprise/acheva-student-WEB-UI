import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ToastService } from '../core/utility/toast.service';
import { selectProfile } from '../core/store/profile/profile.selector';
import { Store } from '@ngrx/store';
import { AppState } from '../core/store/app.state';
import { clearNotification } from '../core/store/notification/notification.action';
import { clearProfile, loadProfile } from '../core/store/profile/profile.action';
import { AuthenticationService } from '../features/auth/services/auth.service';
import { MessagingService } from '../features/messages/services/messaging.service';
import { AccountStatusBanner } from '../shared/account-status-banner/account-status-banner';
import { ViewportService } from '../core/services/viewport';
import { FeaturesService } from '../core/features/features.service';
import { PaymentHoldsService } from '../core/services/payment-holds';
import { ServiceChargeService } from '../core/services/service-charge';
import { BottomNav } from './bottom-nav/bottom-nav';
import { SideBar } from './side-bar/side-bar';
import { ToolBar } from './tool-bar/tool-bar';
import { LiveData, keepFresh } from '../core/live-data';

@Component({
  selector: 'app-layout',
  imports: [SideBar, ToolBar, RouterOutlet, AccountStatusBanner, BottomNav],
  templateUrl: './layout.html',
  styleUrl: './layout.scss',
})
export class Layout {
  private readonly authService = inject(AuthenticationService);
  private readonly store = inject(Store<AppState>);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly messaging = inject(MessagingService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly features = inject(FeaturesService);
  private readonly serviceCharge = inject(ServiceChargeService);
  private readonly holds = inject(PaymentHoldsService);
  private readonly live = inject(LiveData);

  /** Set by `account:changed`, so the move is announced once it has loaded. */
  private announceNextMove = false;

  /** Phone: tab bar and compact top bar instead of the sidebar. */
  private readonly viewport = inject(ViewportService);
  readonly isMobile = this.viewport.isMobile;
  readonly hideTabs = this.viewport.hideTabs;

  expanded = signal<boolean>(true);
  screenWidth = signal<number>(window.innerWidth);

  /** Whether the routed page owns the whole viewport. Declared per route. */
  readonly fullBleed = signal<boolean>(false);

  constructor() {
    this.authService.loadInitialSession();
    this.store.dispatch(loadProfile());
    this.trackFullBleedRoutes();

    // The message stream runs for the whole session, not only while the chat
    // is on screen: the sidebar badges have to move wherever you are, and a
    // reply that lands while you are reading your results must already be in
    // hand when you navigate over.
    this.messaging.start();
    this.destroyRef.onDestroy(() => this.messaging.stop());

    this.followPlacement();
    this.followFeatures();

    keepFresh(() => this.refresh());
    // Signed out: the next student in this tab starts with nothing on hand.
    this.destroyRef.onDestroy(() => {
      this.store.dispatch(clearProfile());
      this.store.dispatch(clearNotification());
    });
  }

  /** What every page leans on: the profile, and what is switched on, charged or locked. */
  private refresh(): void {
    this.store.dispatch(loadProfile());
    this.features.refresh().subscribe();
    this.serviceCharge.refresh();
    this.holds
      .refresh()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ error: () => undefined });
  }

  /**
   * Keep what the university has switched on (white-label §7) current for
   * the menu, the tabs and the page guards: asked once per account, and
   * again on a page change once the answer is a minute old, so a switch
   * Acheva or the partner turns off reaches an open portal soon. Whether
   * there is a service charge (§8) is asked once per account too. Both are
   * asked again with every refresh (see LiveData).
   */
  private followFeatures(): void {
    let accountId: string | undefined;
    effect(() => {
      const id = this.authService.activeAccount()?.id;
      untracked(() => {
        if (id === accountId) return;
        accountId = id;
        this.features.forget();
        this.serviceCharge.forget();
        if (id) {
          this.features.refresh().subscribe();
          this.serviceCharge.refresh();
        }
      });
    });
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => this.features.refreshIfStale());
  }

  /**
   * Keep the department and level on screen equal to the student's record.
   *
   * Every time the live profile loads — on start, and again when the server
   * says a transfer has taken effect — its placement is folded into the
   * stored account, which the dashboard, the toolbar and the results queries
   * read. A transferred student therefore sees their new department without
   * signing out, and the moment it happens if the portal is open.
   */
  private followPlacement(): void {
    this.store
      .select(selectProfile)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((state) => {
        const student = state?.profile?.student;
        if (!student) return;
        const moved = this.authService.adoptLivePlacement(student);
        if (moved && this.announceNextMove) {
          this.announceNextMove = false;
          this.toast.showNotification(
            'success',
            'Your department has changed',
            `You are now in ${student.department?.name ?? 'your new department'}, ${student.level} level.`
          );
        }
      });

    this.messaging.accountChanged$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.announceNextMove = true;
      this.live.changed();
    });
  }

  private trackFullBleedRoutes(): void {
    this.fullBleed.set(this.routeWantsFullBleed());
    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.fullBleed.set(this.routeWantsFullBleed()));
  }

  /** The flag can be declared at any depth, so the whole branch is checked. */
  private routeWantsFullBleed(): boolean {
    let node: ActivatedRoute | null = this.route;
    while (node) {
      // `snapshot` is not populated on a child route until the navigation
      // that activates it has finished, and this runs once before that.
      if (node.snapshot?.data?.['fullBleed'] === true) return true;
      node = node.firstChild;
    }
    return false;
  }

  onToggleSideNav(data: { expanded: boolean }) {
    this.expanded.set(data.expanded);
  }

  getBodyClass = computed(() => {
    let styleClass = '';
    const expanded = this.expanded();
    const screenWidth = this.screenWidth();

    if (expanded && screenWidth > 768) styleClass = 'w-[calc(100%_-_16.5625rem)] ml-[16.5625rem]';
    else if (expanded && screenWidth <= 768) styleClass = 'w-[calc(100%_-_5rem)] ml-[5rem]';

    return styleClass;
  });
}

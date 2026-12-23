import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatBottomSheet } from '@angular/material/bottom-sheet';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { PaymentHoldsService } from '../../core/services/payment-holds';
import { FeaturesService } from '../../core/features/features.service';
import { ServiceChargeService } from '../../core/services/service-charge';
import { FeatureKey } from '../../core/features/feature-catalogue';
import { MessagingService } from '../../features/messages/services/messaging.service';
import { MoreSheet } from '../more-sheet/more-sheet';

interface ITab {
  readonly label: string;
  readonly icon: string;
  readonly route: string;
  /** The routes this tab stands for — Payments covers every pay page. */
  readonly match: readonly string[];
  /** The university switch it belongs to (white-label §7). */
  readonly feature?: FeatureKey;
}

/**
 * Where Payments goes: School Fees, or Departmental Dues where the
 * university does not charge school fees through Acheva, or the service
 * charge where there is one (white-label §8), or Payment History, which
 * always stays (old payments keep their receipts).
 */
const PAYMENT_PAGES: readonly {
  readonly route: string;
  readonly feature?: FeatureKey;
  readonly serviceCharge?: boolean;
}[] = [
  { route: '/school-fees', feature: 'school-fees' },
  { route: '/dues', feature: 'dues' },
  { route: '/service-charge', serviceCharge: true },
  { route: '/payment-history' },
];

/** The four places a student goes most; everything else is under More. */
const TABS: readonly ITab[] = [
  {
    label: 'Home',
    icon: 'icons/menu/dashboard-inactive.svg',
    route: '/dashboard',
    match: ['/dashboard'],
  },
  {
    label: 'Results',
    icon: 'icons/menu/result-chart-inactive.svg',
    route: '/results',
    match: ['/results'],
  },
  {
    label: 'Payments',
    icon: 'icons/menu/payment-history-inactive.svg',
    route: '/school-fees',
    match: ['/school-fees', '/dues', '/service-charge', '/payment-history'],
  },
  {
    label: 'Messages',
    icon: 'icons/menu/messages-inactive.svg',
    route: '/messages',
    match: ['/messages'],
    feature: 'messaging',
  },
];

/** Routes reached from More — its tab lights up on them. */
const MORE_ROUTES = ['/registration', '/support', '/settings', '/notifications'];

/**
 * The phone's bottom tab bar (2026-11-30): Home · Results · Payments ·
 * Messages · More. Icons are drawn through a CSS mask so one SVG can be
 * brand blue when active and grey when not.
 */
@Component({
  selector: 'app-bottom-nav',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <nav class="bnav" aria-label="Main">
      @for (tab of tabs(); track tab.route) {
        <a
          class="bnav__tab"
          [class.bnav__tab--on]="isOn(tab)"
          [routerLink]="tab.route"
          [attr.aria-current]="isOn(tab) ? 'page' : null"
        >
          <span class="bnav__pill">
            <span
              class="bnav__icon"
              [style.--icon]="'url(' + tab.icon + ')'"
              aria-hidden="true"
            ></span>
            @if (tab.route === '/messages' && messaging.unreadTotal() > 0) {
              <span
                class="bnav__badge acva-caption"
                [attr.aria-label]="messaging.unreadTotal() + ' unread'"
                >{{ messaging.unreadLabel() }}</span
              >
            }
          </span>
          <span class="bnav__label acva-caption">{{ tab.label }}</span>
        </a>
      }
      <button
        type="button"
        class="bnav__tab"
        [class.bnav__tab--on]="moreOn()"
        aria-haspopup="dialog"
        (click)="openMore()"
      >
        <span class="bnav__pill">
          <svg class="bnav__svg" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
          @if (messaging.supportUnread() > 0) {
            <span class="bnav__dot" aria-label="Support has replied"></span>
          }
        </span>
        <span class="bnav__label acva-caption">More</span>
      </button>
    </nav>
  `,
  styleUrl: './bottom-nav.scss',
})
export class BottomNav {
  private readonly router = inject(Router);
  private readonly sheet = inject(MatBottomSheet);
  private readonly holds = inject(PaymentHoldsService);
  private readonly features = inject(FeaturesService);
  private readonly serviceCharge = inject(ServiceChargeService);
  readonly messaging = inject(MessagingService);

  private readonly url = signal(this.router.url);

  /**
   * The tabs the university has switched on (white-label §7), Payments
   * opening the first pay page it has. While a payment deadline has the
   * portal locked, only the pay tab stays.
   */
  readonly tabs = computed(() => {
    const charged = this.serviceCharge.applies();
    const payments =
      PAYMENT_PAGES.find(
        (page) => this.features.allows(page.feature) && (!page.serviceCharge || charged)
      )?.route ?? '/payment-history';
    const on = TABS.filter((tab) => this.features.allows(tab.feature)).map((tab) =>
      tab.label === 'Payments' ? { ...tab, route: payments } : tab
    );
    return this.holds.locked()
      ? on.filter((tab) =>
          tab.match.some((route) => this.holds.openRoutes().includes(route.slice(1)))
        )
      : on;
  });

  readonly moreOn = computed(() => MORE_ROUTES.some((route) => this.url().startsWith(route)));

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(inject(DestroyRef))
      )
      .subscribe(() => this.url.set(this.router.url));
  }

  isOn(tab: ITab): boolean {
    return tab.match.some((route) => this.url().startsWith(route));
  }

  openMore(): void {
    this.sheet.open(MoreSheet, { panelClass: 'more-sheet-panel', ariaLabel: 'More' });
  }
}

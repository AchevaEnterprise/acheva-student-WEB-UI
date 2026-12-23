import { TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatBottomSheetRef } from '@angular/material/bottom-sheet';
import { Router } from '@angular/router';
import { PaymentHoldsService } from '../../core/services/payment-holds';
import { FeaturesService } from '../../core/features/features.service';
import { ServiceChargeService } from '../../core/services/service-charge';
import { FeatureKey } from '../../core/features/feature-catalogue';
import { standingLabel } from '../../core/utility/standing-label';
import { AuthenticationService } from '../../features/auth/services/auth.service';
import { MessagingService } from '../../features/messages/services/messaging.service';
import { BrandService } from '../../core/brand/brand.service';

interface IMoreItem {
  readonly label: string;
  readonly hint: string;
  readonly icon: string;
  readonly route: string;
  /** The university switch it belongs to (white-label §7). */
  readonly feature?: FeatureKey;
  /** Shown only where the university charges a service charge (white-label §8). */
  readonly serviceCharge?: boolean;
}

const ITEMS: readonly IMoreItem[] = [
  {
    label: 'Course registration',
    hint: 'Your courses this semester',
    icon: 'icons/menu/courses-inactive.svg',
    route: 'registration',
    feature: 'registration',
  },
  {
    label: 'School fees',
    hint: 'Pay or upload a receipt',
    icon: 'icons/menu/payment-history-inactive.svg',
    route: 'school-fees',
    feature: 'school-fees',
  },
  {
    label: 'Departmental dues',
    hint: 'Your department’s dues',
    icon: 'icons/menu/dues-management-inactive.svg',
    route: 'dues',
    feature: 'dues',
  },
  {
    label: 'Service charge',
    hint: 'Pay it any time',
    icon: 'icons/menu/service-charge-inactive.svg',
    route: 'service-charge',
    serviceCharge: true,
  },
  {
    label: 'Payment history',
    hint: 'Receipts for every payment',
    icon: 'icons/menu/history-inactive.svg',
    route: 'payment-history',
  },
  {
    label: 'Support',
    hint: 'Ask the {brand} team',
    icon: 'icons/menu/support-inactive.svg',
    route: 'support',
  },
  {
    label: 'Settings',
    hint: 'Profile and password',
    icon: 'icons/menu/settings-inactive.svg',
    route: 'settings',
  },
];

/**
 * The phone's "More" sheet (2026-11-30): who is signed in, every page the
 * tab bar has no room for, and signing out.
 */
@Component({
  selector: 'app-more-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TitleCasePipe],
  template: `
    <div class="more">
      <span class="more__handle" aria-hidden="true"></span>
      <header class="more__who">
        <span class="more__avatar" aria-hidden="true">{{ initial() }}</span>
        <div class="more__id">
          <p class="acva-para-2 fw-500">{{ account()?.fullName | titlecase }}</p>
          <p class="acva-caption more__muted">
            {{ account()?.registrationNumber }} · {{ standing() }}
          </p>
        </div>
      </header>

      <ul class="more__list">
        @for (item of items(); track item.route) {
          <li>
            <button type="button" class="more__item" (click)="go(item.route)">
              <span
                class="more__icon"
                [style.--icon]="'url(' + item.icon + ')'"
                aria-hidden="true"
              ></span>
              <span class="more__text">
                <span class="acva-para-2">{{ item.label }}</span>
                <span class="acva-caption more__muted">{{ item.hint }}</span>
              </span>
              @if (item.route === 'support' && messaging.supportUnread() > 0) {
                <span class="more__count acva-caption">{{ messaging.supportLabel() }}</span>
              }
              <svg class="more__chevron" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m9 6 6 6-6 6" />
              </svg>
            </button>
          </li>
        }
      </ul>

      <button type="button" class="more__signout acva-para-2" (click)="signOut()">Sign out</button>
    </div>
  `,
  styleUrl: './more-sheet.scss',
})
export class MoreSheet {
  protected readonly brand = inject(BrandService);
  private readonly ref = inject(MatBottomSheetRef<MoreSheet>);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthenticationService);
  private readonly holds = inject(PaymentHoldsService);
  private readonly features = inject(FeaturesService);
  private readonly serviceCharge = inject(ServiceChargeService);
  readonly messaging = inject(MessagingService);

  readonly account = this.auth.activeAccount;
  readonly initial = computed(() =>
    (this.account()?.fullName ?? 'S').trim().charAt(0).toUpperCase()
  );
  readonly standing = computed(() => {
    const account = this.account();
    const placement = [account?.department?.name, standingLabel(account)].filter(Boolean);
    return placement.join(' · ');
  });

  /**
   * The pages the university has switched on (white-label §7). A locked
   * portal keeps only the pages for paying what is owed.
   */
  readonly items = computed(() => {
    const brand = this.brand.name();
    const charged = this.serviceCharge.applies();
    const on = ITEMS.filter(
      (item) => this.features.allows(item.feature) && (!item.serviceCharge || charged)
    ).map((item) => ({
      ...item,
      hint: item.hint.replace('{brand}', brand),
    }));
    return this.holds.locked()
      ? on.filter((item) => this.holds.openRoutes().includes(item.route))
      : on;
  });

  go(route: string): void {
    this.ref.dismiss();
    void this.router.navigate(['/', route]);
  }

  signOut(): void {
    this.ref.dismiss();
    this.holds.clear();
    this.auth.logOut();
  }
}

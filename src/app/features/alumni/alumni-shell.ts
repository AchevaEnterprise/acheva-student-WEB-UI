import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthenticationService } from '../auth/services/auth.service';
import { Svg } from '../../shared/svg/svg';
import { BrandService } from '../../core/brand/brand.service';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';

/**
 * The alumnus's portal (2026-12-21): one bar with their two pages and Sign
 * out. Deliberately not the student shell — it has no dashboard, fees,
 * registration, messages or notifications to offer them.
 */
@Component({
  selector: 'app-alumni-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BrandLogo, RouterOutlet, RouterLink, RouterLinkActive, Svg],
  template: `
    <div class="alumni">
      <header class="alumni__bar">
        <a
          class="alumni__brand"
          routerLink="/alumni"
          [attr.aria-label]="brand.name() + ' — my results'"
        >
          @if (brand.isDefault()) {
            <app-svg src="icons/logos/acheva-letter.svg" svgWidth="2rem"></app-svg>
            <app-svg class="alumni__wordmark" src="icons/logos/company-name-logo.svg"></app-svg>
          } @else {
            <app-brand-logo />
          }
        </a>
        <nav class="alumni__nav" aria-label="Alumni portal">
          <a
            routerLink="/alumni"
            routerLinkActive="alumni__link--on"
            [routerLinkActiveOptions]="{ exact: true }"
            class="alumni__link acva-para-1"
            >My Results</a
          >
          <a
            routerLink="/alumni/settings"
            routerLinkActive="alumni__link--on"
            class="alumni__link acva-para-1"
            >Settings</a
          >
        </nav>
        <div class="alumni__who">
          <span class="alumni__name acva-para-1" data-testid="alumni-name">{{ name() }}</span>
          <span class="alumni__chip acva-caption">Alumni</span>
          <button type="button" class="alumni__out acva-para-1" (click)="signOut()">
            Sign out
          </button>
        </div>
      </header>
      <main class="alumni__main">
        <router-outlet />
      </main>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100dvh;
      background: color-mix(in srgb, var(--brand-primary) 3.5%, #fff);
    }
    .alumni__bar {
      display: flex;
      align-items: center;
      gap: 24px;
      padding: 12px 32px;
      background: #fff;
      border-bottom: 1px solid #e5e7eb;
      position: sticky;
      top: 0;
      z-index: 10;
      padding-top: max(12px, env(safe-area-inset-top));
    }
    .alumni__brand {
      display: flex;
      align-items: center;
      gap: 8px;
      text-decoration: none;
      --brand-logo-size: 2rem;
      --brand-logo-height: 2rem;
    }
    .alumni__nav {
      display: flex;
      gap: 4px;
      flex: 1;
    }
    .alumni__link {
      padding: 10px 14px;
      border-radius: 8px;
      color: #4b5563;
      text-decoration: none;
      min-height: 44px;
      display: inline-flex;
      align-items: center;
    }
    .alumni__link:hover {
      background: color-mix(in srgb, var(--brand-primary) 8%, #fff);
    }
    .alumni__link--on {
      color: var(--brand-primary);
      background: color-mix(in srgb, var(--brand-primary) 8%, #fff);
      font-weight: 500;
    }
    .alumni__who {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .alumni__name {
      color: #1f2937;
      max-width: 260px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .alumni__chip {
      background: color-mix(in srgb, var(--brand-secondary) 20%, transparent);
      color: var(--brand-primary);
      border-radius: 999px;
      padding: 4px 10px;
    }
    .alumni__out {
      border: 1px solid var(--brand-primary);
      color: var(--brand-primary);
      background: #fff;
      border-radius: 8px;
      padding: 8px 14px;
      font-size: 0.875rem;
      font-weight: 400;
      cursor: pointer;
      min-height: 40px;
    }
    .alumni__out:hover {
      background: color-mix(in srgb, var(--brand-primary) 8%, #fff);
    }
    .alumni__main {
      max-width: 1040px;
      margin: 0 auto;
      padding: 32px;
    }
    @media (max-width: 767px) {
      .alumni__bar {
        flex-wrap: wrap;
        gap: 8px 12px;
        padding: 10px 16px;
      }
      .alumni__wordmark,
      .alumni__name {
        display: none;
      }
      .alumni__who {
        margin-left: auto;
      }
      .alumni__nav {
        order: 3;
        flex-basis: 100%;
      }
      .alumni__main {
        padding: 16px;
      }
    }
  `,
})
export class AlumniShell {
  protected readonly brand = inject(BrandService);
  private readonly auth = inject(AuthenticationService);

  constructor() {
    this.auth.loadInitialSession();
  }

  readonly name = computed(() => this.auth.activeAccount()?.fullName ?? '');

  signOut(): void {
    this.auth.logOut();
  }
}

import { Component, computed, inject, output, signal } from '@angular/core';
import { MatDividerModule } from '@angular/material/divider';

import { MatMenuModule } from '@angular/material/menu';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { MENU } from '../../core/constants/menu';
import { IMenu } from '../../core/models/menu.model';
import { AuthenticationService } from '../../features/auth/services/auth.service';
import { PaymentHoldsService } from '../../core/services/payment-holds';
import { FeaturesService } from '../../core/features/features.service';
import { Svg } from '../../shared/svg/svg';
import { BrandService } from '../../core/brand/brand.service';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';

@Component({
  selector: 'app-side-bar',
  imports: [
    BrandLogo,
    Svg,
    RouterLink,
    RouterLinkActive,
    MatDividerModule,
    MatMenuModule,
    MatDividerModule,
  ],
  templateUrl: './side-bar.html',
  styleUrl: './side-bar.scss',
})
export class SideBar {
  protected readonly brand = inject(BrandService);
  private readonly authService = inject(AuthenticationService);
  private readonly router = inject(Router);

  private readonly holds = inject(PaymentHoldsService);
  private readonly features = inject(FeaturesService);

  /**
   * The pages the university has switched on (white-label §7). While a
   * missed payment deadline has the portal locked (2026-11-11), only the
   * pages for paying it — the rest would only bounce to the lock page.
   */
  appMenu = computed<IMenu[]>(() => {
    const on = MENU.filter((menu) => this.features.allows(menu.feature));
    return this.holds.locked()
      ? on.filter((menu) => this.holds.openRoutes().includes(menu.route))
      : on;
  });
  activeAccount = this.authService.activeAccount;

  expanded = signal<boolean>(window.innerWidth > 768);
  toggleSideNav = output<{ expanded: boolean }>();

  isActiveRoute(menu: IMenu): boolean {
    return this.router.url.includes(menu.route);
  }

  toggleSideBar() {
    this.expanded.update((val) => !val);
    this.toggleSideNav.emit({
      expanded: this.expanded(),
    });
  }

  logout() {
    this.holds.clear();
    this.authService.logOut();
  }
}

import { Component, computed, inject, output, signal } from '@angular/core';
import { MatDividerModule } from '@angular/material/divider';

import { MatMenuModule } from '@angular/material/menu';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { MENU } from '../../core/constants/menu';
import { IMenu } from '../../core/models/menu.model';
import { AuthenticationService } from '../../features/auth/services/auth.service';
import { PaymentHoldsService } from '../../core/services/payment-holds';
import { FeaturesService } from '../../core/features/features.service';
import { ServiceChargeService } from '../../core/services/service-charge';
import { MenuStandIn } from '../../core/services/menu-stand-in';
import { Svg } from '../../shared/svg/svg';
import { BrandService } from '../../core/brand/brand.service';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';

@Component({
  selector: 'app-side-bar',
  imports: [BrandLogo, Svg, RouterLink, MatDividerModule, MatMenuModule],
  templateUrl: './side-bar.html',
  styleUrl: './side-bar.scss',
})
export class SideBar {
  protected readonly brand = inject(BrandService);
  private readonly authService = inject(AuthenticationService);
  private readonly router = inject(Router);

  private readonly holds = inject(PaymentHoldsService);
  private readonly features = inject(FeaturesService);
  private readonly serviceCharge = inject(ServiceChargeService);
  private readonly standIn = inject(MenuStandIn);

  /**
   * The pages the university has switched on (white-label §7), and Service
   * Charge where there is one (§8). While a missed payment deadline has the
   * portal locked (2026-11-11), only the pages for paying it — the rest
   * would only bounce to the lock page.
   */
  appMenu = computed<IMenu[]>(() => {
    const charged = this.serviceCharge.applies();
    const on = MENU.filter(
      (menu) => this.features.allows(menu.feature) && (!menu.serviceCharge || charged)
    );
    return this.holds.locked()
      ? on.filter((menu) => this.holds.openRoutes().includes(menu.route))
      : on;
  });
  activeAccount = this.authService.activeAccount;

  expanded = signal<boolean>(window.innerWidth > 768);
  toggleSideNav = output<{ expanded: boolean }>();

  /** The open page's address, without its query (`?held=results` named no page). */
  private readonly path = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => pathOf(event.urlAfterRedirects))
    ),
    { initialValue: pathOf(this.router.url) }
  );

  /**
   * The item to light: the open page's, or the one it stands in for (the
   * payment success page lights the page the payment was for).
   */
  readonly activeRoute = computed(() => {
    const path = this.path();
    const standIn = this.standIn.routeFor(path);
    if (standIn !== undefined) return standIn;
    const open = this.appMenu().find(
      (menu) => path === `/${menu.route}` || path.startsWith(`/${menu.route}/`)
    );
    return open?.route ?? null;
  });

  isActiveRoute(menu: IMenu): boolean {
    return this.activeRoute() === menu.route;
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

const pathOf = (url: string): string => url.split(/[?#]/)[0];

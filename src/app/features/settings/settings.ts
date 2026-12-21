import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { ViewportService } from '../../core/services/viewport';
import { IMenu } from '../../core/models/menu.model';
import { SettingsMenuList } from './component/settings-menu-list/settings-menu-list';

@Component({
  selector: 'app-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, SettingsMenuList],
  templateUrl: './settings.html',
  styleUrl: './settings.scss',
})
export class Settings {
  private readonly router = inject(Router);
  readonly isMobile = inject(ViewportService).isMobile;
  /** On /settings itself — the phone shows the menu there. */
  readonly atMenu = signal(this.isMenuUrl());

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(inject(DestroyRef))
      )
      .subscribe(() => this.atMenu.set(this.isMenuUrl()));
  }

  private isMenuUrl(): boolean {
    return /^\/settings\/?(\?.*)?$/.test(this.router.url);
  }
  settings: IMenu[] = [
    {
      label: 'Profile Settings',
      description: 'Personal information and other details',
      route: 'profile',
      active_icon: 'icons/general/active-profile-settings-icon.svg',
      inactive_icon: 'icons/general/active-profile-settings-icon.svg',
      isActive: false,
    },
    // {
    //   label: 'Notifications',
    //   description: 'General notifications settings',
    //   route: 'notifications',
    //   active_icon: 'icons/general/inactive-bell-settings-icon.svg',
    //   inactive_icon: 'icons/general/inactive-bell-settings-icon.svg',
    //   isActive: false,
    // },
    {
      label: 'Security',
      description: 'Your password and devices',
      route: 'security',
      active_icon: 'icons/general/inactive-security-settings-icon.svg',
      inactive_icon: 'icons/general/inactive-security-settings-icon.svg',
      isActive: false,
    },
    // {
    //   label: 'Signature',
    //   description: 'Change password',
    //   route: 'signature',
    //   active_icon: 'icons/general/inactive-security-settings-icon.svg',
    //   inactive_icon: 'icons/general/inactive-security-settings-icon.svg',
    //   isActive: false,
    // },
  ];
}

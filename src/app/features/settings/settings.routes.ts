import { Component, inject } from '@angular/core';
import { Router, Routes } from '@angular/router';
import { ViewportService } from '../../core/services/viewport';
import { Settings } from './settings';

/** Phone: /settings is the menu itself; nothing renders beside it. */
@Component({ selector: 'app-settings-home', template: '' })
class SettingsHome {}

export const routes: Routes = [
  {
    path: '',
    component: Settings,
    children: [
      {
        // A desktop opens Profile beside the menu; a phone shows the menu.
        path: '',
        pathMatch: 'full',
        data: { title: 'Settings' },
        canActivate: [
          () =>
            inject(ViewportService).isMobile() ||
            inject(Router).createUrlTree(['/settings/profile']),
        ],
        component: SettingsHome,
      },
      {
        path: 'profile',
        data: {
          title: 'Profile',
          breadcrumbs: [{ label: 'Settings', link: '/settings' }, { label: 'Profile' }],
        },
        loadComponent: () => import('./pages/profile/profile').then((m) => m.Profile),
      },
      {
        path: 'security',
        data: {
          title: 'Security',
          breadcrumbs: [{ label: 'Settings', link: '/settings' }, { label: 'Security' }],
        },
        loadComponent: () => import('./pages/security/security').then((m) => m.Security),
      },
      // notifications / signature are unbuilt stubs and absent from the menu,
      // so they are not routed. A deep link falls through to the dashboard.
    ],
  },
];

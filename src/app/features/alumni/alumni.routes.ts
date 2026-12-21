import { Routes } from '@angular/router';
import { AlumniShell } from './alumni-shell';

export const routes: Routes = [
  {
    path: '',
    component: AlumniShell,
    children: [
      {
        path: '',
        data: { title: 'My Results' },
        loadComponent: () => import('./alumni-record').then((m) => m.AlumniRecord),
      },
      {
        path: 'settings',
        data: { title: 'Settings' },
        loadComponent: () => import('./alumni-settings').then((m) => m.AlumniSettings),
      },
      { path: '**', redirectTo: '' },
    ],
  },
];

import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { detailsGuard } from './core/guards/details.guard';
import { alumniOnlyGuard, studentOnlyGuard } from './core/guards/alumni.guard';
import { identityGuard } from './core/guards/identity.guard';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'auth',
  },
  {
    path: 'auth',
    loadChildren: () => import('./features/auth/auth.route').then((m) => m.routes),
  },
  {
    /**
     * Confirm it's you (2026-12-21): a new student or alumnus photographs an
     * ID before anything else. Outside every shell, for both kinds.
     */
    path: 'identity',
    canMatch: [authGuard],
    data: { title: 'Confirm Your Identity' },
    loadComponent: () => import('./features/identity/identity').then((m) => m.IdentityCheck),
  },
  {
    /**
     * The details the transcript prints, asked for before anything else.
     * Outside the shell on purpose: there is no menu to wander off into
     * until it is done. Also reached from Settings to correct a detail.
     */
    path: 'details',
    canMatch: [authGuard, studentOnlyGuard],
    canActivate: [identityGuard],
    data: { title: 'Your Details' },
    loadComponent: () =>
      import('./features/student-details/student-details').then((m) => m.StudentDetails),
  },
  {
    /**
     * Where a missed payment deadline locks the portal (2026-11-11). Outside
     * the shell, like `/details`: nothing else to wander into until it is paid.
     */
    path: 'payment-required',
    canMatch: [authGuard, studentOnlyGuard],
    canActivate: [identityGuard],
    data: { title: 'Payment Required' },
    loadComponent: () =>
      import('./features/payment-required/payment-required').then((m) => m.PaymentRequired),
  },
  {
    /**
     * An alumnus's portal (2026-12-21): their record, a copy to download,
     * and their devices. Nothing a student has.
     */
    path: 'alumni',
    canMatch: [alumniOnlyGuard],
    canActivate: [identityGuard],
    loadChildren: () => import('./features/alumni/alumni.routes').then((m) => m.routes),
  },
  {
    path: '',
    canMatch: [authGuard, studentOnlyGuard],
    // Who they are first, then the details the transcript prints.
    canActivate: [identityGuard, detailsGuard],
    loadChildren: () => import('./layout/layout.routes').then((m) => m.routes),
  },
  { path: '**', redirectTo: '' },
];

import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthenticationService } from '../../features/auth/services/auth.service';

/**
 * Alumni (2026-12-21) have a portal of their own — their record and their
 * devices — and none of a student's: no dashboard, fees, registration,
 * details or messages. These two guards keep each to their own side. Both
 * return a UrlTree (never navigate), for the reason given in `authGuard`.
 */
export const alumniOnlyGuard: CanMatchFn = () => {
  const auth = inject(AuthenticationService);
  const router = inject(Router);
  if (!auth.isAuthenticated) return router.createUrlTree(['/auth/login']);
  return auth.isAlumnus ? true : router.createUrlTree(['/dashboard']);
};

/** A student's pages: an alumnus who opens one is taken to their record. */
export const studentOnlyGuard: CanMatchFn = () => {
  const auth = inject(AuthenticationService);
  const router = inject(Router);
  return auth.isAlumnus ? router.createUrlTree(['/alumni']) : true;
};

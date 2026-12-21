import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthenticationService } from '../../features/auth/services/auth.service';

/**
 * Keeps a new student or alumnus on `/identity` until their ID is confirmed
 * (2026-12-21). It trusts the stored flag only when it says "held"; an
 * account that says nothing (signed in before the check, or never held)
 * goes on, and the API's 403 `IDENTITY_REQUIRED` — turned into this page by
 * the interceptor — catches anyone the flag is wrong about.
 */
export const identityGuard: CanActivateFn = () => {
  const auth = inject(AuthenticationService);
  const router = inject(Router);
  if (!auth.activeAccount()) auth.loadInitialSession();
  return auth.activeAccount()?.identityRequired === true
    ? router.createUrlTree(['/identity'])
    : true;
};

import { HttpErrorResponse, HttpInterceptorFn, HttpStatusCode } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, NEVER, Subject, switchMap, take, throwError } from 'rxjs';
import { Router } from '@angular/router';
import { AuthenticationService } from '../../features/auth/services/auth.service';
import { PaymentHoldsService } from '../services/payment-holds';
import { ResultsAccessService } from '../services/results-access';
import { ToastService } from '../utility/toast.service';
import { FeaturesService } from '../features/features.service';
import { openPageFeatures } from '../features/page-feature';
import { LiveData } from '../live-data';

let refreshInProgress = false;
let refreshSubject = new Subject<string>();
let refreshFailureCount = 0;
const maxRefreshFailures = 2;
let lastRefreshFailure = 0;
const refreshCooldownMs = 30000; // 30 seconds

/** Routes that start or renew a session: their 401 is an answer, not a lapse. */
const isAuthStep = (url: string): boolean =>
  /\/auth\/[^?]*(refresh-token|signin|login|device-code\/)/.test(url);

/**
 * A 401 that ends the session for good (white-label §7): the university was
 * closed, or the kind of account (alumni) switched off there. Renewing could
 * only be refused again, so the student is signed out and reads why.
 */
const FINAL_SESSION_CODES: ReadonlySet<string> = new Set(['UNIVERSITY_CLOSED', 'FEATURE_OFF']);
let lastFinalSignOut = 0;
let lastFeatureOff = 0;

export const errorHandlerInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthenticationService);
  const toast = inject(ToastService);
  const router = inject(Router);
  const holds = inject(PaymentHoldsService);
  const resultsAccess = inject(ResultsAccessService);
  const features = inject(FeaturesService);
  // A page reading itself again in the background: nobody asked, so a failure
  // is not announced. What moves the student elsewhere (below) still does.
  const refreshing = inject(LiveData).refreshing;

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      // A refused renewal or sign-in step is final: never renew to retry it.
      // The renewal used to catch its OWN 401 here, find a renewal "in
      // progress" (itself) and wait on it forever, so a session the server
      // had ended (a removed device, 2026-12-20, or a deactivated account)
      // was never signed out: the page just stopped loading.
      if (error.status === HttpStatusCode.Unauthorized && isAuthStep(req.url)) {
        return throwError(() => error);
      }

      if (
        error.status === HttpStatusCode.Unauthorized &&
        FINAL_SESSION_CODES.has(error.error?.code)
      ) {
        const now = Date.now();
        if (now - lastFinalSignOut > 5000) {
          lastFinalSignOut = now;
          authService.logOut();
          toast.showNotification(
            'warning',
            'Signed out',
            error.error?.message || 'Your session has ended. Please sign in again.'
          );
        }
        return throwError(() => error);
      }

      if (error.status === HttpStatusCode.Unauthorized) {
        const refreshToken = authService.getRefreshToken;

        if (!refreshToken) {
          authService.logOut();
          toast.showNotification('warning', 'Session Expired', 'Please sign in again.');
          return throwError(() => error);
        }

        if (refreshInProgress) {
          return refreshSubject.pipe(
            take(1),
            switchMap((newToken) => {
              const retryReq = req.clone({
                setHeaders: { Authorization: `Bearer ${newToken}` },
              });
              return next(retryReq);
            })
          );
        }

        // Circuit breaker check — before claiming the renewal, or a tripped
        // breaker leaves it claimed and every later 401 waits forever.
        const now = Date.now();
        if (
          refreshFailureCount >= maxRefreshFailures &&
          now - lastRefreshFailure < refreshCooldownMs
        ) {
          authService.logOut();
          return throwError(() => new Error('Token refresh circuit breaker active'));
        }

        refreshInProgress = true;

        return authService.refreshToken(refreshToken).pipe(
          switchMap((res) => {
            const { accessToken, refreshToken: newRefreshToken } = res.data;
            authService.setToken(accessToken);
            authService.setRefreshToken(newRefreshToken);

            refreshSubject.next(accessToken);
            refreshSubject.complete();

            refreshInProgress = false;
            refreshSubject = new Subject<string>(); // reinitialize
            refreshFailureCount = 0;

            const retryReq = req.clone({
              setHeaders: { Authorization: `Bearer ${accessToken}` },
            });
            return next(retryReq);
          }),
          catchError((refreshError) => {
            refreshInProgress = false;
            // ERROR the requests waiting on this renewal: completing it ended
            // them with no value, so their pages showed placeholders forever.
            refreshSubject.error(refreshError);
            refreshSubject = new Subject<string>();

            refreshFailureCount++;
            lastRefreshFailure = Date.now();

            authService.logOut();
            // A renewal refused for good says why (a closed university).
            const final = FINAL_SESSION_CODES.has(refreshError?.error?.code);
            toast.showNotification(
              'warning',
              final ? 'Signed out' : 'Session Expired',
              final
                ? refreshError.error?.message || 'Your session has ended.'
                : 'Please sign in again.'
            );
            return throwError(() => refreshError);
          })
        );
      }

      // Requests tagged with X-Silent-Error skip all toasts — matches the staff
      // portal's convention. Used by logout, where the user is already signed
      // out locally and has nothing to act on.
      const silent = req.headers.has('X-Silent-Error');

      // A feature the university has switched off (white-label §7): the menu
      // learns at once. A page of that feature cannot work, so it is left
      // for the dashboard and the student reads why; an action they took
      // says why too. A refused READ from anywhere else (a card on the
      // dashboard) stays quiet: nobody asked for it.
      //
      // The page being left hears nothing more (NEVER), or its own "could
      // not load" toast would replace the reason. The reason goes up a task
      // later, so it also outlasts the failure toast of an action on a page
      // that stays. (The staff portal's interceptor does the same.)
      if (error.status === HttpStatusCode.Forbidden && error.error?.code === 'FEATURE_OFF') {
        features.refresh().subscribe();
        const onItsPage = openPageFeatures(router).has(error.error?.feature);
        const isRead = req.method === 'GET' || req.method === 'HEAD';
        const now = Date.now();
        if ((onItsPage || (!silent && !isRead)) && now - lastFeatureOff > 3000) {
          lastFeatureOff = now;
          const message = error.error?.message || 'This is not available at your university.';
          setTimeout(() => toast.showNotification('warning', 'Not available', message));
        }
        if (onItsPage) {
          void router.navigateByUrl(authService.homeRoute());
          return NEVER;
        }
        return throwError(() => error);
      }

      if (silent) {
        return throwError(() => error);
      }

      // A new account confirms its ID before anything else (2026-12-21): not
      // an error to toast — take them to the ID page.
      if (error.status === HttpStatusCode.Forbidden && error.error?.code === 'IDENTITY_REQUIRED') {
        authService.setIdentityRequired(true, error.error?.identityStatus ?? 'REQUIRED');
        if (!router.url.startsWith('/identity')) void router.navigateByUrl('/identity');
        return throwError(() => error);
      }

      // A missed payment deadline has the portal locked (2026-11-11): not an
      // error to toast — take them to the page that explains it and lets
      // them pay.
      if (error.status === HttpStatusCode.Forbidden && error.error?.code === 'PAYMENT_HOLD') {
        holds.refresh().subscribe({ error: () => undefined });
        void router.navigateByUrl('/payment-required');
        return throwError(() => error);
      }

      // Results held by school fees (2026-12-10): not an error to toast.
      // From the Results page the student goes straight to School Fees,
      // which says their results open once they pay (2026-12-12).
      if (
        error.status === HttpStatusCode.Forbidden &&
        error.error?.code === 'SCHOOL_FEES_REQUIRED'
      ) {
        resultsAccess.held(error.error?.message ?? null);
        if (/^\/results(\/|\?|$)/.test(router.url)) {
          void router.navigateByUrl('/school-fees?held=results');
        }
        return throwError(() => error);
      }

      if (refreshing) return throwError(() => error);

      if (error.status === HttpStatusCode.Forbidden) {
        toast.showNotification(
          'error',
          'Unauthorized',
          error.error.message || 'You are unauthorized'
        );
      }

      if (error.status === HttpStatusCode.BadRequest) {
        toast.showNotification('error', 'Error Occurred', error.error.message);
      }

      // Sign-in, sign-up and reset are rate-limited. Without this the button
      // simply stopped spinning and nothing said why.
      if (error.status === HttpStatusCode.TooManyRequests) {
        toast.showNotification(
          'warning',
          'Too many attempts',
          'Please wait a minute, then try again.'
        );
      }

      // A page LOADING something that is not there yet is not an error the
      // student did — the page shows its own empty state (2026-11-10). Only
      // an action that hits a missing record is worth a toast.
      if (error.status === HttpStatusCode.NotFound && req.method !== 'GET') {
        toast.showNotification(
          'error',
          'Resource Not Found',
          error.error.message || 'The resource you are trying to access does not exist'
        );
      }

      // Never echo a 500's text: the server answers "Internal Server Error",
      // which tells a student nothing they can act on.
      if (error.status === HttpStatusCode.InternalServerError) {
        toast.showNotification(
          'error',
          'Something went wrong',
          'We could not complete that. Please try again in a moment.'
        );
      }

      return throwError(() => error);
    })
  );
};

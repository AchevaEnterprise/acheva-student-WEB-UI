import { HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { tap } from 'rxjs';

import { LiveData } from '../live-data';

const WRITES = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Sent as writes, but nothing a page shows changes: signing in and out and
 * the emailed codes, messages (they have their own stream), read marks, the
 * ID check (its answer is the new state), a serial for a download, and
 * opening a payment page (nothing is paid until the way back confirms it).
 */
const CHANGES_NOTHING = [
  /\/auth\//,
  /\/messaging\//,
  /\/notifications(\/|$)/,
  /\/identity\/me(\/review)?$/,
  /\/issue$/,
  /\/me\/checkout$/,
  /\/transactions\/dues\/[^/]+$/,
];

export function changesData(req: HttpRequest<unknown>): boolean {
  if (!WRITES.has(req.method)) return false;
  return !CHANGES_NOTHING.some((path) => path.test(req.url));
}

/** Every save that goes through refreshes what is on screen (see LiveData). */
export const liveInterceptor: HttpInterceptorFn = (req, next) => {
  if (!changesData(req)) return next(req);
  const live = inject(LiveData);
  return next(req).pipe(
    tap((event) => {
      if (event instanceof HttpResponse) live.changed();
    }),
  );
};

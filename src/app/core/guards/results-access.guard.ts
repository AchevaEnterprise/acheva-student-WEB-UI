import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { ResultsAccessService } from '../services/results-access';

/** `/school-fees?held=results` — the fees page then says why they are there. */
export const HELD_PARAMS = { held: 'results' } as const;

/**
 * Keeps a student whose results are held by school fees off the results
 * page and takes them straight to School Fees, which says at the top that
 * their results open once they pay (the user, 2026-12-12). A failed check
 * lets them through: the server still refuses the results themselves.
 */
export const resultsAccessGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(ResultsAccessService)
    .check()
    .pipe(
      map((access) =>
        access.open ? true : router.createUrlTree(['/school-fees'], { queryParams: HELD_PARAMS })
      ),
      catchError(() => of(true))
    );
};

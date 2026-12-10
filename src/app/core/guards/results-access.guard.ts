import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { ResultsAccessService } from '../services/results-access';

/**
 * Keeps a student whose results are held by school fees off the results
 * page, on `/results-held` instead. A failed check lets them through: the
 * server still refuses the results themselves.
 */
export const resultsAccessGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(ResultsAccessService)
    .check()
    .pipe(
      map((access) => (access.open ? true : router.createUrlTree(['/results-held']))),
      catchError(() => of(true))
    );
};

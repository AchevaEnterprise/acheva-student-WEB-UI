import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { catchError, map, of } from 'rxjs';

import { ServiceChargeService } from '../services/service-charge';

/**
 * `/service-charge` only where there is a charge (white-label §8): the menu
 * item is shown only then, so a typed address elsewhere goes to the
 * dashboard. When the API cannot be asked, the page opens and shows its
 * own error, rather than a student who owes being turned away.
 */
export const serviceChargeGuard: CanActivateFn = () => {
  const charges = inject(ServiceChargeService);
  const router = inject(Router);
  if (charges.applies()) return true;
  return charges.load().pipe(
    map((state) => (state.applies ? true : router.createUrlTree(['/dashboard']))),
    catchError(() => of(true))
  );
};

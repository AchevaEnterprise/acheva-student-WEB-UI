import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, map, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { IAPIResponse } from '../models/api-response.model';
import { IResultsAccess } from '../models/results-access.model';

/**
 * Whether the student's results are open (the user, 2026-12-10): they wait
 * on school fees the way registration does — the first payment (the whole
 * fee on a one-payment plan) opens first semester, the full fee second
 * semester. The server refuses every results
 * route with `SCHOOL_FEES_REQUIRED` while they are held; this keeps the
 * portal from offering what would be refused, and says what to pay.
 */
@Injectable({ providedIn: 'root' })
export class ResultsAccessService {
  private readonly http = inject(HttpClient);

  readonly access = signal<IResultsAccess | null>(null);

  check(): Observable<IResultsAccess> {
    return this.http
      .get<IAPIResponse<IResultsAccess>>(`${environment.BASE_URL}/school-fees/me/results-access`)
      .pipe(
        map((response) => response.data),
        tap((access) => this.access.set(access))
      );
  }

  /** What a refused results call said: held, and why. */
  held(reason: string | null): void {
    this.access.set({ open: false, reason });
  }
}

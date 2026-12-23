import { HttpClient, HttpHeaders } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { finalize, map, Observable, shareReplay, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { IAPIResponse } from '../models/api-response.model';
import { IServiceChargeCheckout, IServiceChargeState } from '../models/service-charge.model';

/** A background read or an action the page reports itself: never the interceptor's toast. */
const SILENT = new HttpHeaders({ 'X-Silent-Error': '1' });

/**
 * The service charge at a partner's university (`/service-charge/me`,
 * white-label §8). The side bar, the phone's tabs and More sheet, and the
 * page's guard read `applies`, so the menu item shows only where there is a
 * charge. Until the API has answered it is hidden: unlike a feature switch,
 * nobody is missing anything while it waits.
 *
 * Asking counts the student for the session (the API does it), which is the
 * moment the charge first appears.
 */
@Injectable({ providedIn: 'root' })
export class ServiceChargeService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.BASE_URL}/service-charge`;

  readonly state = signal<IServiceChargeState | null>(null);
  readonly applies = computed(() => this.state()?.applies === true);

  private inFlight: Observable<IServiceChargeState> | null = null;
  /** Moves on every `forget`, so a late answer for the last account is dropped. */
  private generation = 0;

  /** Ask the API: when the shell starts, when the page opens, after a payment. */
  load(): Observable<IServiceChargeState> {
    if (this.inFlight) return this.inFlight;
    const asked = this.generation;
    const request = this.http
      .get<IAPIResponse<IServiceChargeState>>(`${this.base}/me`, { headers: SILENT })
      .pipe(
        map((resp) => resp.data),
        tap((state) => {
          // Asked for an account since signed out or switched: not its answer.
          if (asked === this.generation) this.state.set(state);
        }),
        finalize(() => {
          if (this.inFlight === request) this.inFlight = null;
        }),
        shareReplay(1)
      );
    this.inFlight = request;
    return request;
  }

  /** `load` for callers that only want the signal kept current. */
  refresh(): void {
    this.load().subscribe({ error: () => undefined });
  }

  /** Open (or continue) Paystack's checkout for one session's line. */
  checkout(lineId: string): Observable<IServiceChargeCheckout> {
    return this.http
      .post<IAPIResponse<IServiceChargeCheckout>>(
        `${this.base}/me/checkout`,
        { lineId },
        { headers: SILENT }
      )
      .pipe(map((resp) => resp.data));
  }

  /** Signed out, or another account: the last answer was someone else's. */
  forget(): void {
    this.generation += 1;
    this.inFlight = null;
    this.state.set(null);
  }
}

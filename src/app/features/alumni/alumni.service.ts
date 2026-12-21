import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { IAPIResponse } from '../../core/models/api-response.model';
import { IIssuedTranscript, ITranscript } from '../transcript/models/transcript.model';

/** An alumnus as their portal shows them: "Alumni" where a level would be. */
export interface IAlumnusProfile {
  readonly id: string;
  readonly fullName: string;
  readonly registrationNumber: string;
  readonly email: string | null;
  readonly admissionYear: string;
  readonly standing: string;
  readonly courseAdvisor: string;
  readonly school: { _id: string; name: string; acronym: string | null } | null;
  readonly faculty: { _id: string; name: string } | null;
  readonly department: { _id: string; name: string } | null;
}

/**
 * The alumnus's portal (2026-12-21). Their record is the transcript's own
 * payload, worked out by the server from the grades their department's
 * Head approved; nothing here recalculates a GPA.
 */
@Injectable({ providedIn: 'root' })
export class AlumniService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.BASE_URL}/alumni`;

  me(): Observable<IAPIResponse<IAlumnusProfile>> {
    return this.http.get<IAPIResponse<IAlumnusProfile>>(`${this.url}/me`);
  }

  record(): Observable<IAPIResponse<ITranscript>> {
    return this.http.get<IAPIResponse<ITranscript>>(`${this.url}/me/record`);
  }

  /** A copy to download: the serial and the exact snapshot it vouches for. */
  issue(): Observable<IAPIResponse<IIssuedTranscript>> {
    return this.http.post<IAPIResponse<IIssuedTranscript>>(`${this.url}/me/record/issue`, {});
  }
}

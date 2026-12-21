import { HttpClient, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { IAPIResponse } from '../../core/models/api-response.model';

export type IdentityStatus = 'REQUIRED' | 'PENDING_REVIEW' | 'VERIFIED' | 'NOT_REQUIRED';

/** Where the account stands on the ID check, as `GET /identity/me` gives it. */
export interface IIdentityState {
  readonly required: boolean;
  readonly status: IdentityStatus;
  readonly attempts: number;
  readonly maxAttempts: number;
  readonly attemptsLeft: number;
  readonly lastReasons: readonly string[];
  readonly canAskForReview: boolean;
  readonly rejectedReason: string | null;
  readonly documentKind: string | null;
  readonly documentLabel: string | null;
  readonly verifiedAt: string | null;
  readonly fullName: string;
}

export interface IIdentitySubmitResult extends IIdentityState {
  readonly passed: boolean;
  readonly reasons: readonly string[];
}

/** Errors here are shown on the page, never as a toast. */
const QUIET = { headers: new HttpHeaders({ 'X-Silent-Error': 'true' }) };

/**
 * The ID check (2026-12-21). The photo goes as `FormData`, which the payload
 * interceptor leaves as it is; it is read on Acheva's own server.
 */
@Injectable({ providedIn: 'root' })
export class IdentityService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.BASE_URL}/identity/me`;

  state(): Observable<IAPIResponse<IIdentityState>> {
    return this.http.get<IAPIResponse<IIdentityState>>(this.url, QUIET);
  }

  submit(photo: Blob, name: string): Observable<IAPIResponse<IIdentitySubmitResult>> {
    const form = new FormData();
    form.append('document', photo, name);
    return this.http.post<IAPIResponse<IIdentitySubmitResult>>(this.url, form, QUIET);
  }

  requestReview(): Observable<IAPIResponse<IIdentityState>> {
    return this.http.post<IAPIResponse<IIdentityState>>(`${this.url}/review`, {}, QUIET);
  }
}

/** The longest side a photo is sent at: plenty for the reader, a fraction of the data. */
const MAX_SIDE = 2000;

/**
 * A phone photo is often 4–8 MB; on mobile data that is a long wait for
 * nothing the reader needs. Scale it to 2000 px and re-encode as JPEG, the
 * camera's turn applied. Anything that cannot be drawn goes as it is.
 */
export async function shrinkPhoto(file: File): Promise<{ blob: Blob; name: string }> {
  const original = { blob: file as Blob, name: file.name || 'id.jpg' };
  if (typeof createImageBitmap !== 'function' || !/^image\/(jpeg|png|webp)$/.test(file.type))
    return original;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 1_500_000) {
      bitmap.close();
      return original;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
    return blob ? { blob, name: 'id.jpg' } : original;
  } catch {
    return original;
  }
}

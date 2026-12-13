import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { IAPIResponse } from '../../core/models/api-response.model';

export interface IRegistrationEntry {
  readonly _id: string;
  readonly course: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly units: number;
  readonly type: 'COMPULSORY' | 'ELECTIVE' | 'SIWES' | 'CARRYOVER';
  readonly status: 'REGISTERED' | 'DROPPED';
  /**
   * How the line got here. `RECONCILIATION` means publish-time reconciliation
   * added or swapped it — the student never chose it themselves, so it is
   * badged in the table. `note` carries the reason.
   */
  readonly source: 'AUTO' | 'CA' | 'STUDENT' | 'RECONCILIATION';
  readonly electiveGroup: string | null;
  readonly note: string | null;
  /**
   * No room this semester: failed courses are registered first and the load
   * stops at 24 units (2026-12-13). Registered for them in `deferredToSession`.
   */
  readonly deferred?: boolean;
  readonly deferredToSession?: string | null;
}

export interface IMyRegistration {
  readonly registration: {
    readonly _id: string;
    readonly session: string;
    readonly semester: string;
    readonly level: string;
    readonly status: 'ACTIVE' | 'PENDING_CA_APPROVAL' | 'NEEDS_ATTENTION';
    readonly totalUnits: number;
    readonly nonSiwesUnits: number;
    readonly entries: IRegistrationEntry[];
    /** How it was made: AUTO = by Acheva once fees were paid (2026-12-12). */
    readonly source?: 'AUTO' | 'CA' | 'STUDENT' | 'RECONCILIATION';
    readonly createdAt?: string;
  } | null;
  readonly settings: {
    readonly activeSession: string;
    readonly activeSemester: string;
    readonly registrationGraceDays: number;
  } | null;
  readonly grace: {
    readonly editableUntil: string;
    readonly daysLeft: number;
    readonly canEdit: boolean;
  } | null;
  readonly electiveOptions: readonly {
    readonly course: { _id: string; courseCode: string; courseTitle: string };
    readonly units: number;
    readonly electiveGroup: string | null;
  }[];
  /** Courses excused in an earlier semester that must still be taken. */
  readonly excusedCourses: readonly IOutstandingExcusedCourse[];
  /**
   * Why there is no registration yet, when there is none. Registration is
   * done FOR the student once their school fees clear the semester
   * (2026-12-12), so this is usually the fees.
   */
  readonly notRegistered?: {
    readonly reason: string;
    readonly blockedBy: 'SCHOOL_FEES' | 'CURRICULUM' | 'STANDING' | null;
  } | null;
}

/** The note the engine leaves on an elective it chose at random. */
export const RANDOM_PICK_PREFIX = 'Picked for you at random';

/**
 * A course the student was excused from sitting. It did NOT affect their
 * CGPA — but it is still owed, and comes back in a later session as an
 * ordinary registration rather than a carry-over.
 */
export interface IOutstandingExcusedCourse {
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly units: number;
  readonly courseSemester: string;
  readonly originalType: 'COMPULSORY' | 'ELECTIVE' | 'SIWES' | 'CARRYOVER';
  /** Excused from the exam, or pushed to a later session for lack of room. */
  readonly owedBecause?: 'EXCUSED' | 'DEFERRED';
  readonly excusedInSession: string;
  readonly excusedInLevel: string;
  readonly excusedAt: string | null;
}

/* ── Extra year ─────────────────────────────────────────────────────────── */

/** A course the student failed and must retake. Not optional. */
export interface IExtraYearRetake {
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly units: number;
  /** It can only be retaken in the semester it runs in. */
  readonly courseSemester: string;
  readonly failedInSession: string;
  readonly failedInLevel: string;
  readonly attempts: number;
}

/** A final-year course from somewhere in the faculty, available to borrow. */
export interface IBorrowableCourse {
  readonly courseId: string;
  readonly courseCode: string;
  readonly courseTitle: string;
  readonly units: number;
  readonly semester: string;
  readonly departmentId: string;
  /** Whose programme it belongs to — often not the student's own. */
  readonly departmentName: string | null;
  readonly level: string;
}

/** The shortfall, per semester, because that is how the load is counted. */
export interface IExtraYearSemesterNeed {
  readonly semester: string;
  readonly carryOverUnits: number;
  readonly unitsStillNeeded: number;
}

export interface IExtraYearOptions {
  readonly student: { id: string; name: string; registrationNumber: string };
  readonly mustRetake: IExtraYearRetake[];
  readonly canBorrow: IBorrowableCourse[];
  readonly load: {
    readonly min: number;
    readonly max: number;
    readonly perSemester: IExtraYearSemesterNeed[];
  };
}

@Injectable({ providedIn: 'root' })
export class RegistrationService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.BASE_URL}/registrations`;

  /** What an extra-year student must retake, may borrow, and has to reach. */
  extraYearOptions(): Observable<IAPIResponse<IExtraYearOptions>> {
    return this.http.get<IAPIResponse<IExtraYearOptions>>(`${this.baseUrl}/me/extra-year`);
  }

  /**
   * Propose the year's load.
   *
   * A proposal, not a registration — it lands awaiting the Course
   * Advisor. One flat list of course ids: which are retakes and which are
   * borrowed is decided by the SERVER from the student's own carry-over
   * ledger, never claimed by the client.
   */
  proposeExtraYear(session: string, courseIds: string[]): Observable<IAPIResponse<unknown>> {
    return this.http.post<IAPIResponse<unknown>>(`${this.baseUrl}/me/extra-year`, {
      session,
      courseIds,
    });
  }

  me(): Observable<IAPIResponse<IMyRegistration>> {
    return this.http.get<IAPIResponse<IMyRegistration>>(`${this.baseUrl}/me`);
  }

  editElectives(body: {
    add?: { courseId: string }[];
    drop?: { courseId: string }[];
  }): Observable<IAPIResponse<IMyRegistration>> {
    return this.http.patch<IAPIResponse<IMyRegistration>>(`${this.baseUrl}/me/electives`, body);
  }
}

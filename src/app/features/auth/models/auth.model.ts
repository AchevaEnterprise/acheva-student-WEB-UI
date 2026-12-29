import { IDepartment, IFaculty, ISchool, LevelsEnum } from '../../../core/models/school.model';

export interface ILogIn {
  email: string;
  password: string;
}

export interface ISignUp {
  fullName: string;
  registrationNumber: string;
  faculty: string;
  department: string;
  school: string;
  email: string;
  password: string;
  confirmPassword: string;
  session: string;
  level: LevelsEnum;
}

export interface IAuthProfile {
  id: string;
  fullName: string;
  registrationNumber: string;
  email: string;
  faculty: IFaculty;
  department: IDepartment;
  school: ISchool;
  session: string;
  level: LevelsEnum;
  /** ALUMNUS: a former student from their department's archive (2026-12-21). */
  accountType: 'STUDENT' | 'ALUMNUS';
  emailVerified: true;
  /**
   * True until the student has given the details the transcript prints —
   * the portal holds them on `/details` until then. Absent on a session
   * signed in before this existed, which the guard settles with the server.
   */
  detailsRequired?: boolean;
  /**
   * True while a new account has not confirmed its ID (2026-12-21): the
   * portal holds them on `/identity`. Absent on accounts from before the
   * check, which are never held.
   */
  identityRequired?: boolean;
  identityStatus?: 'REQUIRED' | 'PENDING_REVIEW' | 'VERIFIED' | null;
  /**
   * True on a sign-up session (2026-12-26): signed up, ID not confirmed
   * yet, email not confirmed yet. It opens only `/identity`; the email code
   * comes after the ID, and a full session after the code.
   */
  signupSession?: boolean;
  /** IN_PROGRAMME · AWAITING_RESULTS · EXTRA_YEAR · GRADUATED — see `standing-label.ts`. */
  academicStanding?: 'IN_PROGRAMME' | 'AWAITING_RESULTS' | 'EXTRA_YEAR' | 'GRADUATED' | 'ALUMNI';
  extraYear?: number;
  graduatedSession?: string | null;
  accessToken: string;
  refreshToken: string;
}

export type IAccount = Omit<IAuthProfile, 'accessToken' | 'refreshToken'>;

/**
 * What sign-up answers, and sign-in for a sign-up whose ID is not confirmed
 * yet (2026-12-26). `signupToken` is there only when the ID comes next;
 * without it the email code is already on its way.
 */
export interface ISignUpAnswer {
  _id: string;
  email: string;
  fullName: string;
  identityRequired: boolean;
  identityStatus: IAuthProfile['identityStatus'];
  signupToken?: string;
}

/** Is this answer a sign-up session for the ID page? */
export function isSignUpSession(data: unknown): data is ISignUpAnswer & { signupToken: string } {
  return !!data && typeof (data as ISignUpAnswer).signupToken === 'string';
}

export interface IStudentRegProfile {
  _id: string;
  fullName: string;
  registrationNumber: string;
  faculty: IFaculty;
  department: IDepartment;
  school: ISchool;
  level: LevelsEnum;
  admissionYear: string;
  accountType: 'STUDENT';
  emailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
  /**
   * 'ALUMNUS' when the number is a former student's, from an approved old
   * result sheet (2026-12-21): `level` and `courseAdvisor` then read
   * "Alumni", and `claimed` says someone has already signed up for it.
   */
  kind?: 'ALUMNUS';
  courseAdvisor?: string;
  claimed?: boolean;
}

/** An alumnus signing up: only what is theirs to give (2026-12-21). */
export interface IAlumnusSignUp {
  registrationNumber: string;
  school: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface IResetPassword {
  /** The six-digit code from the reset email. */
  token: string;
  password: string;
  confirmPassword: string;
}

export interface IAccessRefreshToken {
  accessToken: string;
  refreshToken: string;
}

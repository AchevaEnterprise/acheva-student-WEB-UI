import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { JwtHelperService } from '@auth0/angular-jwt';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { IAPIResponse } from '../../../core/models/api-response.model';
import { STORAGE_KEYS } from '../../../core/models/storage.model';
import {
  clearStorageKeepingDevice,
  deviceKey,
  IDeviceCodeRequired,
  IDeviceCodeResent,
  isDeviceCodeRequired,
} from '../../../core/security/device-sign-in';
import {
  IAccessRefreshToken,
  IAccount,
  IAlumnusSignUp,
  IAuthProfile,
  ILogIn,
  IResetPassword,
  ISignUp,
  isSignUpSession,
  ISignUpAnswer,
  IStudentRegProfile,
} from '../models/auth.model';

@Injectable({
  providedIn: 'root',
})
export class AuthenticationService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly jwtHelper: JwtHelperService = new JwtHelperService();

  private readonly authUrl = `${environment.BASE_URL}/auth`;
  private readonly baseUrl = `${environment.BASE_URL}`;

  activeAccount = signal<Partial<IAccount> | null>(null);

  setToken(token: string) {
    localStorage.setItem(STORAGE_KEYS.TOKEN, token);
  }

  get getToken() {
    return localStorage.getItem(STORAGE_KEYS.TOKEN);
  }

  setRefreshToken(refreshToken: string) {
    localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
  }

  get getRefreshToken() {
    return localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
  }

  public get isAuthenticated(): boolean {
    const token = this.getToken;

    if (!token) return false;

    // A token that is not a JWT at all (edited, truncated) makes the helper
    // THROW, failing the route guard mid-navigation on a blank page.
    // Unreadable means signed out.
    try {
      return !this.jwtHelper.isTokenExpired(token);
    } catch {
      return false;
    }
  }

  /**
   * Sign in. A browser this account has not remembered gets no session yet:
   * the answer says a code went to their email (2026-12-20), and
   * `verifyDeviceCode` finishes the sign-in.
   */
  public signIn(
    payload: ILogIn
  ): Observable<IAPIResponse<IAuthProfile | IDeviceCodeRequired | ISignUpAnswer>> {
    return this.http
      .post<IAPIResponse<IAuthProfile | IDeviceCodeRequired | ISignUpAnswer>>(
        `${this.authUrl}/students/signin`,
        {
          ...payload,
          deviceKey: deviceKey(),
        }
      )
      .pipe(
        tap((resp) => {
          // A sign-up whose ID is not confirmed yet goes back to the ID page.
          if (isSignUpSession(resp.data)) this.adoptSignUpSession(resp.data);
          else if (!isDeviceCodeRequired(resp.data)) this.adoptSession(resp.data as IAuthProfile);
        })
      );
  }

  /**
   * Store a sign-up session (2026-12-26): signed up, ID next. It opens only
   * the ID page and has no refresh token; the email code follows the ID,
   * and the full session comes from signing in after the code.
   */
  public adoptSignUpSession(data: ISignUpAnswer & { signupToken: string }): void {
    clearStorageKeepingDevice();
    this.setToken(data.signupToken);
    this.activeAccount.set({
      id: data._id,
      email: data.email,
      fullName: data.fullName,
      identityRequired: true,
      identityStatus: data.identityStatus ?? 'REQUIRED',
      signupSession: true,
    });
    localStorage.setItem(STORAGE_KEYS.ACTIVE_ACCOUNT, JSON.stringify(this.activeAccount()));
  }

  /** Leave a sign-up session for the email-code page, signed out. */
  public leaveSignUpSession(): void {
    const account = this.activeAccount();
    clearStorageKeepingDevice();
    this.activeAccount.set(null);
    void this.router.navigate(['/auth/confirm-email'], {
      queryParams: { accountId: account?.id, email: account?.email },
    });
  }

  /** The code from the email: the session sign-in withheld (2026-12-20). */
  public verifyDeviceCode(
    challengeId: string,
    code: string,
    rememberDevice: boolean
  ): Observable<IAPIResponse<IAuthProfile>> {
    return this.http
      .post<IAPIResponse<IAuthProfile>>(
        `${this.authUrl}/device-code/verify`,
        { challengeId, code, rememberDevice, deviceKey: deviceKey() },
        { headers: { 'X-Silent-Error': 'true' } }
      )
      .pipe(tap((resp) => this.adoptSession(resp.data)));
  }

  /** A new code, at most once a minute. */
  public resendDeviceCode(challengeId: string): Observable<IAPIResponse<IDeviceCodeResent>> {
    return this.http.post<IAPIResponse<IDeviceCodeResent>>(
      `${this.authUrl}/device-code/resend`,
      { challengeId, deviceKey: deviceKey() },
      { headers: { 'X-Silent-Error': 'true' } }
    );
  }

  /** Store a session the server issued. */
  private adoptSession(data: IAuthProfile): void {
    const { accessToken, refreshToken, ...rest } = data;
    this.setToken(accessToken);
    this.setRefreshToken(refreshToken);
    this.activeAccount.set(rest);
    localStorage.setItem(STORAGE_KEYS.ACTIVE_ACCOUNT, JSON.stringify(this.activeAccount()));
  }

  public signUp(payload: ISignUp): Observable<IAPIResponse<ISignUpAnswer>> {
    return this.http.post<IAPIResponse<ISignUpAnswer>>(
      `${this.authUrl}/students/register`,
      payload
    );
  }

  /** An alumnus's sign-up (2026-12-21); the confirm page finishes it as a student's. */
  public signUpAlumnus(payload: IAlumnusSignUp): Observable<IAPIResponse<unknown>> {
    return this.http.post<IAPIResponse<unknown>>(`${this.authUrl}/alumni/register`, payload);
  }

  /**
   * True for an alumnus's session (2026-12-21): read off the token itself,
   * which the server signed, rather than the stored account.
   */
  get isAlumnus(): boolean {
    const token = this.getToken;
    if (!token) return false;
    try {
      return this.jwtHelper.decodeToken<{ accountType?: string }>(token)?.accountType === 'ALUMNUS';
    } catch {
      return false;
    }
  }

  /**
   * Where a signed-in person starts: the ID page while their ID is not
   * confirmed (2026-12-21), else an alumnus's record or the dashboard.
   */
  homeRoute(): string {
    if (this.activeAccount()?.identityRequired === true) return '/identity';
    return this.isAlumnus ? '/alumni' : '/dashboard';
  }

  /** Record whether the account is still held for its ID, in memory and storage. */
  setIdentityRequired(required: boolean, status: IAccount['identityStatus'] = null): void {
    if (!this.activeAccount()) this.loadInitialSession();
    const current = this.activeAccount();
    if (!current) return;
    this.activeAccount.set({ ...current, identityRequired: required, identityStatus: status });
    localStorage.setItem(STORAGE_KEYS.ACTIVE_ACCOUNT, JSON.stringify(this.activeAccount()));
  }

  /**
   * Fold the student's LIVE placement into the stored account.
   *
   * The account in local storage is a sign-in snapshot, and the dashboard,
   * the toolbar and the results queries all read department and level from
   * it. A department transfer takes effect at the close of a session — very
   * likely while the student is signed in — so without this they went on
   * seeing, and querying as, the department they had left until they signed
   * out. `/students/profile` reads the database, so its student is the truth.
   *
   * Returns true when something actually moved.
   */
  adoptLivePlacement(student: {
    department?: IAccount['department'];
    faculty?: IAccount['faculty'];
    level?: string;
    session?: string;
    academicStanding?: IAccount['academicStanding'];
    extraYear?: number;
    graduatedSession?: string | null;
  }): boolean {
    const current = this.activeAccount();
    if (!current || !student?.department) return false;

    // A standing change (into extra year, or graduating) is a move too.
    const moved =
      current.department?._id !== student.department._id ||
      String(current.level ?? '') !== String(student.level ?? '') ||
      (current.academicStanding ?? 'IN_PROGRAMME') !==
        (student.academicStanding ?? 'IN_PROGRAMME') ||
      (current.extraYear ?? 0) !== (student.extraYear ?? 0);
    if (!moved) return false;

    this.activeAccount.set({
      ...current,
      department: student.department,
      faculty: student.faculty ?? current.faculty,
      level: (student.level ?? current.level) as IAccount['level'],
      academicStanding: student.academicStanding ?? current.academicStanding,
      extraYear: student.extraYear ?? current.extraYear,
      graduatedSession: student.graduatedSession ?? current.graduatedSession ?? null,
    });
    localStorage.setItem(STORAGE_KEYS.ACTIVE_ACCOUNT, JSON.stringify(this.activeAccount()));
    return true;
  }

  /** Record whether the student still owes their details, in memory and storage. */
  setDetailsRequired(required: boolean): void {
    // A page opened fresh may not have read the stored account yet; without
    // this the flag was never written and the guard sent them back to the form.
    if (!this.activeAccount()) this.loadInitialSession();
    const current = this.activeAccount();
    if (!current) return;
    this.activeAccount.set({ ...current, detailsRequired: required });
    localStorage.setItem(STORAGE_KEYS.ACTIVE_ACCOUNT, JSON.stringify(this.activeAccount()));
  }

  loadInitialSession() {
    const account = localStorage.getItem(STORAGE_KEYS.ACTIVE_ACCOUNT);
    if (account) this.activeAccount.set(JSON.parse(account));
  }

  public getStudentProfile() {
    const userId = this.jwtHelper.decodeToken(this.getToken!)._id;
    return this.http.get<IAPIResponse<IAuthProfile>>(`${this.baseUrl}/students/${userId}`).pipe(
      tap((resp) => {
        if (resp.status) {
          this.activeAccount.set(resp.data);
          localStorage.setItem(STORAGE_KEYS.ACTIVE_ACCOUNT, JSON.stringify(this.activeAccount()));
        }
      })
    );
  }

  public getProfile() {
    const userId = this.jwtHelper.decodeToken(this.getToken!)._id;
    return this.http.get<IAPIResponse<IAuthProfile>>(`${this.baseUrl}/students/${userId}`).pipe(
      tap((resp) => {
        if (resp.status) {
          this.activeAccount.set(resp.data);
          localStorage.setItem(STORAGE_KEYS.ACTIVE_ACCOUNT, JSON.stringify(this.activeAccount()));
        }
      })
    );
  }

  getStudentProfileByRegNo(
    regNo: string,
    school: string
  ): Observable<IAPIResponse<IStudentRegProfile>> {
    let params = new HttpParams();
    params = params.append('registrationNumber', regNo);
    params = params.append('school', school);
    return this.http.get<IAPIResponse<IStudentRegProfile>>(`${this.authUrl}/students`, { params });
  }

  forgotPassword(email: string): Observable<IAPIResponse<unknown>> {
    return this.http.post<IAPIResponse<unknown>>(
      `${this.authUrl}/forgot-password`,
      { email },
      { params: { accountType: 'STUDENT' } }
    );
  }

  resendEmailVerification(email: string): Observable<IAPIResponse<unknown>> {
    return this.http.post<IAPIResponse<unknown>>(
      `${this.authUrl}/resend-email-verification`,
      { email },
      // STUDENT: with LECTURER the server looked the address up among staff,
      // so a student's "Resend" always failed with "user not found".
      { params: { accountType: 'STUDENT' } }
    );
  }

  confirmCode(accountId: string, token: string): Observable<IAPIResponse<{ token: string }>> {
    return this.http.patch<IAPIResponse<{ token: string }>>(
      `${this.authUrl}/verify-email/${accountId}`,
      // The browser that proves the mailbox is remembered (2026-12-20).
      { token, deviceKey: deviceKey() }
    );
  }

  /**
   * Complete a password reset.
   *
   * The body was `{ payload }` — the fields nested one level deeper than
   * the DTO expects — and carried no token, against a path that did not
   * exist (`/reset-password/:id` at the time). A student could not reset
   * their password at all. It is flat now, and carries both halves: the
   * opaque `requestId` and the code from the email.
   */
  resetPassword(payload: IResetPassword, requestId: string): Observable<IAPIResponse<unknown>> {
    return this.http.patch<IAPIResponse<unknown>>(`${this.authUrl}/reset-password`, {
      ...payload,
      requestId,
      // A reset forgets every device but this one (2026-12-20).
      deviceKey: deviceKey(),
    });
  }

  refreshToken(refreshToken: string): Observable<IAPIResponse<IAccessRefreshToken>> {
    return this.http.post<IAPIResponse<IAccessRefreshToken>>(
      `${this.authUrl}/students/refresh-token`,
      { refreshToken }
    );
  }

  /**
   * Ends the session on the server as well as locally.
   *
   * Local state is cleared FIRST and unconditionally: a logout that waits on
   * the network could be refused, and leaving someone signed in because a
   * request failed is the worse outcome. The server call is best-effort — it
   * revokes the refresh token so a captured one cannot outlive the session.
   */
  logOut() {
    const refreshToken = this.getRefreshToken;
    const token = this.getToken;

    // The browser's device key stays: signing out does not forget the device.
    clearStorageKeepingDevice();
    this.router.navigate(['auth']);

    if (!token) return;

    this.http
      .post(
        `${this.authUrl}/logout`,
        { refreshToken },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            // Nothing useful to say if this fails: the student is already
            // signed out locally and on their way to the login page.
            'X-Silent-Error': 'true',
          },
        }
      )
      .subscribe({ error: () => undefined });
  }
}

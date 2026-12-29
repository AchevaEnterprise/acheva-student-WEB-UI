import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Observable, of, throwError } from 'rxjs';
import { ToastService } from '../../../../core/utility/toast.service';
import { AuthenticationService } from '../../services/auth.service';
import { signUpProblem } from '../../utils/sign-up-problem';
import { SignUp } from './sign-up';

/**
 * After Create Account (2026-12-29): the ID page opens, or the form says why
 * not. A failure nothing covered, or a page file missing after a release,
 * left the student on the form with no reason.
 */
describe('Sign up: what follows Create Account', () => {
  let fixture: ComponentFixture<SignUp>;
  let navigate: jasmine.Spy;
  let loadPage: jasmine.Spy;
  let adopt: jasmine.Spy;
  let signUp: jasmine.Spy;

  const session = { _id: 's1', email: 'ada@example.com', fullName: 'Ada Obi', signupToken: 't' };

  async function setup(answer: Observable<unknown>) {
    signUp = jasmine.createSpy('signUp').and.returnValue(answer);
    adopt = jasmine.createSpy('adoptSignUpSession');
    await TestBed.configureTestingModule({
      imports: [SignUp],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Store, useValue: { dispatch: () => undefined, select: () => of([]) } },
        { provide: ToastService, useValue: { showNotification: () => undefined } },
        { provide: AuthenticationService, useValue: { signUp, adoptSignUpSession: adopt } },
      ],
    }).compileComponents();

    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(SignUp);
    loadPage = spyOn(
      fixture.componentInstance as unknown as { loadPage(url: string): void },
      'loadPage'
    );
    await fixture.whenStable();
  }

  async function create() {
    fixture.componentInstance.submitForm();
    await fixture.whenStable();
  }

  const shown = (): string | null =>
    (fixture.nativeElement as HTMLElement)
      .querySelector('[data-testid="sign-up-problem"]')
      ?.textContent?.trim() ?? null;

  it('opens the ID page once the account is made', async () => {
    await setup(of({ status: true, data: session }));
    await create();

    expect(adopt).toHaveBeenCalledOnceWith(session);
    expect(navigate.calls.mostRecent().args[0]).toEqual(['/identity']);
    expect(loadPage).not.toHaveBeenCalled();
    expect(shown()).toBeNull();
  });

  it('loads the ID page afresh when its file is gone after a release', async () => {
    await setup(of({ status: true, data: session }));
    navigate.and.rejectWith(new TypeError('Failed to fetch dynamically imported module'));
    await create();

    expect(adopt).toHaveBeenCalledBefore(loadPage);
    expect(loadPage).toHaveBeenCalledOnceWith('/identity');
  });

  it('keeps the account in the address when the email code page has to load afresh', async () => {
    await setup(of({ status: true, data: { _id: 's1' } }));
    navigate.and.rejectWith(new TypeError('Failed to fetch dynamically imported module'));
    await create();

    expect(loadPage.calls.mostRecent().args[0]).toContain('/auth/confirm-email?accountId=s1');
  });

  for (const status of [0, 413, 500, 502, 503, 504]) {
    it(`says so on the form when sign-up fails with ${status}`, async () => {
      await setup(throwError(() => new HttpErrorResponse({ status })));
      await create();

      expect(shown()).toBeTruthy();
      expect(navigate).not.toHaveBeenCalled();
      expect(fixture.componentInstance.isLoading()).toBeFalse();
    });
  }

  it('keeps the reason for a number or email already in use on the form', async () => {
    const message = 'This email is already used by another Acheva account.';
    await setup(throwError(() => new HttpErrorResponse({ status: 409, error: { message } })));
    await create();

    expect(shown()).toBe(message);
  });

  it('clears the reason on the next try', async () => {
    await setup(throwError(() => new HttpErrorResponse({ status: 503 })));
    await create();
    expect(shown()).toBeTruthy();

    signUp.and.returnValue(of({ status: true, data: session }));
    await create();
    expect(shown()).toBeNull();
  });
});

describe('signUpProblem', () => {
  const http = (status: number, message?: unknown) =>
    signUpProblem(new HttpErrorResponse({ status, error: { message } }));

  it('blames the connection only when nothing answered', () => {
    expect(http(0)).toContain('internet connection');
    expect(http(503)).not.toContain('internet connection');
  });

  it('never shows a server fault in its own words', () => {
    expect(http(500, 'Internal Server Error')).not.toContain('Internal');
    expect(http(429, 'ThrottlerException: Too Many Requests')).not.toContain('Throttler');
  });

  it('shows every reason a refusal lists', () => {
    expect(http(400, ['Enter an email', 'Choose a school'])).toBe('Enter an email. Choose a school');
  });

  it('has an answer for an error that is not from the server', () => {
    expect(signUpProblem(new Error('decrypt'))).toBeTruthy();
    expect(http(409)).toBeTruthy();
  });
});

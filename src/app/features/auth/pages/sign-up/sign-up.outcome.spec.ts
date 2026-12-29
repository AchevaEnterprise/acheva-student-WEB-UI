import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, Validators } from '@angular/forms';
import { MatSelectChange } from '@angular/material/select';
import { provideRouter, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { Observable, of, throwError } from 'rxjs';
import { ToastService } from '../../../../core/utility/toast.service';
import { AuthenticationService } from '../../services/auth.service';
import { signUpProblem, unfinishedSignUp } from '../../utils/sign-up-problem';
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
  let lookUp: jasmine.Spy;

  const session = { _id: 's1', email: 'ada@example.com', fullName: 'Ada Obi', signupToken: 't' };

  async function setup(answer: Observable<unknown>) {
    signUp = jasmine.createSpy('signUp').and.returnValue(answer);
    adopt = jasmine.createSpy('adoptSignUpSession');
    lookUp = jasmine.createSpy('getStudentProfileByRegNo').and.returnValue(of({ data: null }));
    await TestBed.configureTestingModule({
      imports: [SignUp],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Store, useValue: { dispatch: () => undefined, select: () => of([]) } },
        { provide: ToastService, useValue: { showNotification: () => undefined } },
        {
          provide: AuthenticationService,
          useValue: { signUp, adoptSignUpSession: adopt, getStudentProfileByRegNo: lookUp },
        },
      ],
    }).compileComponents();

    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(SignUp);
    fixture.componentInstance.form.patchValue(
      {
        fullname: 'Ada Obi',
        email: 'ada@example.com',
        registrationNumber: '20171048835',
        school: 'school1',
        faculty: 'faculty1',
        department: 'department1',
        admissionYear: '2017',
        level: '100',
        password: 'Str0ng!pass',
        confirm_password: 'Str0ng!pass',
      },
      { emitEvent: false }
    );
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

  const button = (): HTMLButtonElement =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('app-button button')!;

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

  it('says what is left when the form is not finished', async () => {
    await setup(of({ status: true, data: session }));
    fixture.componentInstance.form.patchValue({ email: 'ada@' });
    await fixture.whenStable();

    expect(button().disabled).toBeFalse();
    button().click();
    await fixture.whenStable();

    expect(shown()).toBe('Enter a valid email address.');
    expect(signUp).not.toHaveBeenCalled();
  });

  it('looks up a number typed before the school was chosen', async () => {
    await setup(of({ status: true, data: session }));
    lookUp.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    fixture.componentInstance.getFaculties({ value: 'school2' } as MatSelectChange);
    await fixture.whenStable();

    expect(lookUp).toHaveBeenCalledOnceWith('20171048835', 'school2');
    expect(shown()).toContain('could not look up your registration number');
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

describe('unfinishedSignUp', () => {
  const box = (value: string | null) => new FormControl(value, Validators.required);

  it('names the first empty box from the top', () => {
    expect(unfinishedSignUp({ level: box(null), fullname: box('') })).toBe('Enter your full name.');
  });

  it('passes over a box filled from the roll and switched off', () => {
    const level = box(null);
    level.disable();
    expect(unfinishedSignUp({ level })).toBeNull();
  });
});

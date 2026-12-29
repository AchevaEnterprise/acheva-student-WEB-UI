import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { AbstractControl } from '@angular/forms';

const NOT_FINISHED =
  'Acheva could not finish creating your account. Please try again with the same details in a moment.';
const NO_ANSWER =
  'Acheva could not be reached. Check your internet connection, then try again with the same details.';
const TOO_MANY = 'Too many attempts. Please wait a minute, then try again.';

/** Refusals whose text the server words for the student. */
const WORDED: ReadonlySet<number> = new Set([
  HttpStatusCode.BadRequest,
  HttpStatusCode.Forbidden,
  HttpStatusCode.NotFound,
  HttpStatusCode.Conflict,
]);

/**
 * Why a sign-up did not go through, for the line above Create Account.
 * Every failure has one: a dropped connection, a gateway's 502-504 or an
 * answer that could not be read used to stop the spinner and say nothing.
 */
export function signUpProblem(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return NOT_FINISHED;
  if (error.status === 0) return NO_ANSWER;
  if (error.status === HttpStatusCode.TooManyRequests) return TOO_MANY;
  // Never a 5xx's own text: it tells a student nothing they can act on.
  if (!WORDED.has(error.status)) return NOT_FINISHED;

  const message: unknown = error.error?.message;
  const text = Array.isArray(message) ? message.join('. ') : message;
  return typeof text === 'string' && text.trim() ? text : NOT_FINISHED;
}

/** The form's boxes in the order they stand, and what to say when one is empty. */
const BOXES: readonly (readonly [name: string, empty: string])[] = [
  ['school', 'Select your school.'],
  ['registrationNumber', 'Enter your registration number.'],
  ['fullname', 'Enter your full name.'],
  ['email', 'Enter your email address.'],
  ['faculty', 'Select your faculty.'],
  ['department', 'Select your department.'],
  ['admissionYear', 'Select your admission year.'],
  ['level', 'Select your level.'],
  ['password', 'Create a password.'],
  ['confirm_password', 'Confirm your password.'],
];

/** The first box that keeps the form from being sent, in words, or null when none does. */
export function unfinishedSignUp(controls: Record<string, AbstractControl>): string | null {
  for (const [name, empty] of BOXES) {
    const control = controls[name];
    // A box filled from the roll is switched off, and is never `invalid`.
    if (!control?.invalid) continue;
    if (control.hasError('email')) return 'Enter a valid email address.';
    if (control.hasError('pattern')) {
      return 'Your password needs 8 to 50 characters, with a capital letter, a small letter, a number and a symbol.';
    }
    return empty;
  }
  return null;
}

import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';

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

/** `GET /school-fees/me/results-access` — whether school fees let the student see results. */
export interface IResultsAccess {
  readonly open: boolean;
  /** What to pay, when they are held. */
  readonly reason: string | null;
}

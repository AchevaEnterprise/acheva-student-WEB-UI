/**
 * The service charge, as the student's portal reads it (white-label §8).
 *
 * A partner's university charges each student once a session they are on
 * the roll. The student sees ONE line per session, called "Service charge":
 * never who takes which part of it. It has no deadline and holds nothing
 * back (the user, 2026-12-22). Every amount is KOBO, as the server sends it.
 */
export interface IServiceChargeLine {
  readonly id: string;
  readonly session: string;
  /** "Service charge 2026/2027". */
  readonly name: string;
  /** What the charge is, before Paystack's charge. */
  readonly chargeKobo: number;
  /** Paystack's charge, paid on top. */
  readonly processingFeeKobo: number;
  /** What the student pays on Paystack: the charge and Paystack's charge. */
  readonly totalKobo: number;
  readonly paid: boolean;
  readonly paidAt: string | null;
  /** The completed payment's reference, for its receipt. */
  readonly reference: string | null;
  /** Counted while the charge was nothing: there is nothing to pay. */
  readonly nothingToPay: boolean;
}

export interface IServiceChargeState {
  /** False where the university charges none, or the student is not counted yet. */
  readonly applies: boolean;
  readonly name?: string;
  /** False while payments of the charge are paused. */
  readonly payable: boolean;
  readonly pausedReason: string | null;
  readonly lines: readonly IServiceChargeLine[];
}

export interface IServiceChargeCheckout {
  /** Paystack's checkout, or the success page when an earlier one went through. */
  readonly link: string;
  readonly reference: string;
  /** An unfinished checkout opened in the last 15 minutes is continued. */
  readonly resumed: boolean;
  /** That earlier checkout went through after all: `link` is the success page. */
  readonly alreadyPaid: boolean;
}

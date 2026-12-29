import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { filter, firstValueFrom, fromEvent } from 'rxjs';

import { IServiceChargeLine } from '../../core/models/service-charge.model';
import { formatNaira } from '../../core/naira';
import { ServiceChargeService } from '../../core/services/service-charge';
import { profileSelector } from '../../core/store/profile/profile.selector';
import { ToastService } from '../../core/utility/toast.service';
import { Skeleton } from '../../shared/skeleton/skeleton';
import { ReceiptExportService } from '../payment-history/export/receipt-export.service';
import { PaymentsService } from '../payment-history/services/payments.service';
import { keepFresh } from '../../core/live-data';

/**
 * The service charge (white-label §8): what a partner's university charges
 * each student once a session they are on the roll. One line per session,
 * never who takes which part of it. It has no deadline and nothing in the
 * portal waits on it (the user, 2026-12-22), so the page asks nothing of
 * the student but offers the payment.
 *
 * Paying is Paystack's checkout in this tab (a popup is what phones block),
 * which returns to `/dues/complete`, the success page for every payment.
 */
@Component({
  selector: 'app-service-charge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, Skeleton],
  templateUrl: './service-charge.html',
  styleUrl: './service-charge.scss',
})
export class ServiceCharge implements OnInit {
  private readonly charges = inject(ServiceChargeService);
  private readonly payments = inject(PaymentsService);
  private readonly exporter = inject(ReceiptExportService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly profile = inject(Store).selectSignal(profileSelector);

  readonly loading = signal(true);
  readonly failed = signal(false);
  /** The line whose checkout is opening. */
  readonly starting = signal<string | null>(null);
  /** The reference whose receipt is being prepared. */
  readonly downloading = signal<string | null>(null);

  readonly state = this.charges.state;
  readonly lines = computed(() => this.state()?.lines ?? []);
  readonly payable = computed(() => this.state()?.payable === true);
  readonly pausedReason = computed(() => this.state()?.pausedReason ?? null);
  readonly applies = computed(() => this.state()?.applies === true);

  constructor() {
    keepFresh(() => this.load(true));
  }

  ngOnInit(): void {
    this.load();
    // Back from Paystack, a browser may restore this page as it was left
    // (Safari does): Pay still "starting", the line still unpaid. Start over.
    fromEvent<PageTransitionEvent>(window, 'pageshow')
      .pipe(
        filter((event) => event.persisted),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.starting.set(null);
        this.load();
      });
  }

  /** Asked every time the page opens: a payment may have landed since. */
  load(quiet = false): void {
    if (!quiet) {
      this.loading.set(true);
      this.failed.set(false);
    }
    this.charges
      .load()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.failed.set(false);
          this.loading.set(false);
        },
        error: () => {
          if (quiet) return;
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  /** Open (or continue) Paystack's checkout for one session. */
  pay(line: IServiceChargeLine): void {
    if (!this.payable() || this.starting() || line.paid || line.nothingToPay) return;
    this.starting.set(line.id);
    this.charges
      .checkout(line.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (checkout) => {
          // Pressed Pay with an earlier checkout still open: say where they
          // are going before the page changes under them.
          if (checkout.resumed) {
            this.toast.showNotification(
              'success',
              checkout.alreadyPaid ? 'That payment went through' : 'Continuing your payment',
              checkout.alreadyPaid
                ? 'Your earlier payment was completed. Showing it now.'
                : `You already started paying the ${line.session} service charge. Taking you back to finish it.`
            );
          }
          window.location.href = checkout.link;
        },
        error: (error: HttpErrorResponse) => {
          this.starting.set(null);
          // Paid already (another tab, another device): show it.
          if (error.status === 409) this.load();
          // A 500 says nothing a student can act on; a 503 says to retry.
          const message: unknown = error.status === 500 ? null : error.error?.message;
          this.toast.showNotification(
            'error',
            'Could not start the payment',
            typeof message === 'string' && message
              ? message
              : 'The payment page could not be opened. Nothing was charged. Please try again in a moment.'
          );
        },
      });
  }

  /** The paid session's receipt, the same document Payment History gives. */
  async downloadReceipt(line: IServiceChargeLine): Promise<void> {
    const reference = line.reference;
    if (!reference || this.downloading()) return;
    this.downloading.set(reference);
    try {
      const resp = await firstValueFrom(this.payments.receipt(reference));
      await this.exporter.download(resp.data, this.profile()?.student?.school?.name ?? '');
    } catch {
      this.toast.showNotification(
        'error',
        'Could not prepare the receipt',
        'Try again, or download it from Payment History.'
      );
    } finally {
      this.downloading.set(null);
    }
  }

  money(kobo: number): string {
    return formatNaira(kobo);
  }
}

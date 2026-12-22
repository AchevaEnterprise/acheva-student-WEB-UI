import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { ToastService } from '../../core/utility/toast.service';
import { AuthenticationService } from '../auth/services/auth.service';
import { DevicesCardComponent } from '../settings/component/devices-card/devices-card.component';

/**
 * An alumnus's settings (2026-12-21): the browsers signed in to their
 * account, and a new password by the emailed code, the way every student
 * resets one.
 */
@Component({
  selector: 'app-alumni-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DevicesCardComponent],
  template: `
    <section class="settings" aria-labelledby="settings-title">
      <h1 id="settings-title" class="acva-heading-5 fw-500">Settings</h1>

      <div class="card">
        <h2 class="acva-heading-6 fw-500">Password</h2>
        <p class="acva-para-1 muted">
          We email a 6-digit code to {{ email() || 'your email' }}; enter it with your new password.
          Every other browser is signed out when you change it.
        </p>
        <button
          type="button"
          class="outline acva-para-1"
          [disabled]="sending()"
          (click)="resetPassword()"
        >
          {{ sending() ? 'Sending…' : 'Email me a code' }}
        </button>
      </div>

      <app-devices-card />
    </section>
  `,
  styles: `
    .settings {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .card {
      background: #fff;
      border: 1px solid #e5e7eb;
      border-radius: 12px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
      padding: 24px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      align-items: flex-start;
    }
    .muted {
      color: #6b7280;
    }
    .outline {
      border: 1px solid var(--brand-primary);
      color: var(--brand-primary);
      background: #fff;
      border-radius: 8px;
      padding: 8px 14px;
      font-size: 0.875rem;
      font-weight: 400;
      cursor: pointer;
      min-height: 44px;
    }
    .outline:disabled {
      opacity: 0.6;
      cursor: default;
    }
    @media (max-width: 767px) {
      .card {
        padding: 16px;
      }
      .outline {
        width: 100%;
      }
    }
  `,
})
export class AlumniSettings {
  private readonly auth = inject(AuthenticationService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly sending = signal(false);
  readonly email = computed(() => this.auth.activeAccount()?.email ?? '');

  resetPassword(): void {
    const email = this.email();
    if (!email || this.sending()) return;
    this.sending.set(true);
    this.auth
      .forgotPassword(email)
      .pipe(finalize(() => this.sending.set(false)))
      .subscribe({
        next: (res) => {
          this.toast.showNotification(
            'success',
            'Check your email',
            'A 6-digit code is on its way.'
          );
          void this.router.navigate(['/auth/create-password'], {
            queryParams: { email, requestId: (res.data as { requestId: string }).requestId },
          });
        },
      });
  }
}

import { CommonModule } from '@angular/common';
import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { Component, inject, signal, OnDestroy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatRippleModule } from '@angular/material/core';
import { MatFormFieldModule, MatPrefix, MatSuffix } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { Button } from '../../../../shared/form/button/button';
import { Svg } from '../../../../shared/svg/svg';
import { AuthBanner } from '../../components/auth-banner/auth-banner';
import { Subscription, finalize } from 'rxjs';
import { AuthenticationService } from '../../services/auth.service';
import { ToastService } from '../../../../core/utility/toast.service';
import {
  deviceCodeProblem,
  IDeviceCodeRequired,
  isDeviceCodeRequired,
} from '../../../../core/security/device-sign-in';
import {
  DeviceCodeStepComponent,
  IDeviceCodeEntry,
} from '../../components/device-code-step/device-code-step.component';
import { BrandService } from '../../../../core/brand/brand.service';
import { BrandLogo } from '../../../../shared/brand-logo/brand-logo';
import { BrandFooter } from '../../../../shared/brand-footer/brand-footer';

@Component({
  selector: 'app-login',
  imports: [
    BrandFooter,
    BrandLogo,
    CommonModule,
    RouterLink,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatRippleModule,
    MatIconModule,
    MatPrefix,
    MatSuffix,
    AuthBanner,
    Button,
    Svg,
    DeviceCodeStepComponent,
  ],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login implements OnDestroy {
  protected readonly brand = inject(BrandService);
  private readonly authService = inject(AuthenticationService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  showPassword = signal(false);
  isLoading = signal(false);
  /** A sign-in waiting on the code emailed for a new browser (2026-12-20). */
  readonly codeStep = signal<IDeviceCodeRequired | null>(null);
  readonly codeError = signal('');
  readonly checkingCode = signal(false);
  private readonly sub: Subscription = new Subscription();

  form: FormGroup = new FormGroup({
    email: new FormControl<string>('', [Validators.required, Validators.email]),
    password: new FormControl<string>('', Validators.required),
  });

  constructor() {
    // Phone keyboards append a space after an autocompleted address; the
    // email validator then failed and "Log In" stayed disabled with no
    // explanation. An email address never contains whitespace.
    const email = this.form.controls['email'];
    email.valueChanges.pipe(takeUntilDestroyed()).subscribe((value: string | null) => {
      const trimmed = (value ?? '').trim();
      if (value !== trimmed) email.setValue(trimmed, { emitEvent: false });
    });
  }

  submitForm() {
    // A double-click lands both clicks before the button re-renders disabled,
    // and every extra sign-in counts against the 5-per-minute limit.
    if (this.isLoading()) return;
    this.isLoading.set(true);

    this.sub.add(
      this.authService
        .signIn(this.form.value)
        .pipe(finalize(() => this.isLoading.set(false)))
        .subscribe({
          next: (res) => {
            if (!res.status) return;
            if (isDeviceCodeRequired(res.data)) {
              this.codeError.set('');
              this.codeStep.set(res.data);
              return;
            }
            void this.router.navigateByUrl(this.authService.homeRoute());
          },
          error: (err: HttpErrorResponse) => {
            if (
              err.status === HttpStatusCode.Forbidden &&
              err.error?.message === 'email not verified'
            ) {
              this.resumeVerification(this.form.value.email as string);
            }
          },
        })
    );
  }

  /**
   * The password was right but the email was never confirmed — usually the
   * student left the code page during sign-up, and nothing led back to it.
   * Send a fresh code and take them there.
   */
  private resumeVerification(email: string) {
    this.authService.resendEmailVerification(email).subscribe({
      next: (res) => {
        const user = (res.data as { user?: { id: string } }).user;
        if (!user) return;
        this.toast.showNotification(
          'warning',
          'Confirm your email',
          `We sent a new code to ${email}. Enter it to finish setting up your account.`
        );
        void this.router.navigate(['/auth/confirm-email'], {
          queryParams: { accountId: user.id, email },
        });
      },
      error: () => undefined,
    });
  }

  /** The code from the email finishes the sign-in. */
  submitCode(entry: IDeviceCodeEntry): void {
    const held = this.codeStep();
    if (!held || this.checkingCode()) return;
    this.checkingCode.set(true);
    this.codeError.set('');
    this.sub.add(
      this.authService
        .verifyDeviceCode(held.challengeId, entry.code, entry.remember)
        .pipe(finalize(() => this.checkingCode.set(false)))
        .subscribe({
          next: (res) => {
            if (res.status) void this.router.navigateByUrl(this.authService.homeRoute());
          },
          error: (err: unknown) => this.codeRefused(err),
        })
    );
  }

  resendCode(): void {
    const held = this.codeStep();
    if (!held) return;
    this.codeError.set('');
    this.sub.add(
      this.authService.resendDeviceCode(held.challengeId).subscribe({
        next: (res) => {
          this.codeStep.set({ ...held, ...res.data });
          this.toast.showNotification(
            'success',
            'New code sent',
            `Check ${res.data.sentTo}. Only the newest code works.`
          );
        },
        error: (err: unknown) => this.codeRefused(err),
      })
    );
  }

  /** Back to the email and password (keeps what was typed). */
  leaveCodeStep(): void {
    this.codeStep.set(null);
    this.codeError.set('');
  }

  private codeRefused(err: unknown): void {
    const problem = deviceCodeProblem(err);
    const held = this.codeStep();
    if (problem.startAgain) {
      this.leaveCodeStep();
      this.toast.showNotification('warning', 'Sign in again', problem.message);
      return;
    }
    if (held && problem.resendInSeconds !== null) {
      this.codeStep.set({ ...held, resendInSeconds: problem.resendInSeconds });
    }
    this.codeError.set(problem.message);
  }

  togglePasswordVisibility() {
    this.showPassword.update((show) => !show);
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }
}

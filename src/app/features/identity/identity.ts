import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';

import { Skeleton } from '../../shared/skeleton/skeleton';
import { Svg } from '../../shared/svg/svg';
import { AuthenticationService } from '../auth/services/auth.service';
import { IdentityService, IIdentityState, shrinkPhoto } from './identity.service';
import { BrandService } from '../../core/brand/brand.service';
import { BrandLogo } from '../../shared/brand-logo/brand-logo';
import { MatDialog } from '@angular/material/dialog';
import { confirmFirst } from '../../shared/confirmation/confirmation';
import { keepFresh } from '../../core/live-data';

type Stage = 'loading' | 'pick' | 'sending' | 'confirmed' | 'review' | 'error';

/**
 * "Confirm it's you" (the user, 2026-12-21). A new student or alumnus sends
 * a photo of any identity document carrying their name: a NIN slip or card,
 * a driver's licence, a passport, a voter's card, or another country's ID.
 * Acheva reads it on its own server; three tries, then Acheva's admins look
 * at it by hand. Outside every shell: there is nothing else to open first.
 */
@Component({
  selector: 'app-identity-check',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BrandLogo, Skeleton, Svg],
  templateUrl: './identity.html',
  styleUrl: './identity.scss',
})
export class IdentityCheck implements OnInit, OnDestroy {
  protected readonly brand = inject(BrandService);
  private readonly api = inject(IdentityService);
  private readonly auth = inject(AuthenticationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);

  readonly stage = signal<Stage>('loading');
  readonly state = signal<IIdentityState | null>(null);
  readonly photo = signal<File | null>(null);
  readonly preview = signal<string | null>(null);
  /** A refusal that cost no try (wrong file, too small, same photo). */
  readonly problem = signal<string | null>(null);
  readonly asking = signal(false);

  readonly reasons = computed(() => this.state()?.lastReasons ?? []);
  readonly triesLine = computed(() => {
    const left = this.state()?.attemptsLeft ?? 0;
    return left === 1 ? '1 try left' : `${left} tries left`;
  });
  /**
   * The document as it reads mid-sentence: "your passport", "your national
   * ID", but "your NIN slip or card" (an acronym keeps its capitals).
   */
  readonly documentPhrase = computed(() => {
    const label = this.state()?.documentLabel ?? '';
    if (label.length > 1 && label[1] === label[1].toUpperCase() && /[A-Z]/.test(label[1]))
      return label;
    return label.charAt(0).toLowerCase() + label.slice(1);
  });
  readonly email = computed(() => this.auth.activeAccount()?.email ?? 'your email');

  constructor() {
    // Waiting on a person: coming back to the tab shows what they decided.
    keepFresh(() => {
      if (this.stage() === 'review') this.load(true);
    });
  }

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.dropPreview();
  }

  load(quiet = false): void {
    if (!quiet) this.stage.set('loading');
    this.api
      .state()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => this.settle(response.data),
        error: () => {
          if (!quiet) this.stage.set('error');
        },
      });
  }

  onPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    input.value = '';
    if (!file) return;
    this.problem.set(null);
    this.dropPreview();
    this.photo.set(file);
    this.preview.set(URL.createObjectURL(file));
  }

  clearPhoto(): void {
    this.dropPreview();
    this.photo.set(null);
  }

  async send(): Promise<void> {
    const file = this.photo();
    if (!file || this.stage() === 'sending') return;
    this.stage.set('sending');
    this.problem.set(null);
    const { blob, name } = await shrinkPhoto(file);
    this.api
      .submit(blob, name)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.clearPhoto();
          this.settle(response.data);
        },
        error: (error: HttpErrorResponse) => {
          this.stage.set('pick');
          this.problem.set(this.messageOf(error));
          // The account may have moved on (another tab, or Acheva decided).
          if (error.status === 409) this.load();
        },
      });
  }

  askForReview(): void {
    if (this.asking()) return;
    confirmFirst(this.dialog, { title: 'Ask a person to check your last photo?', message: `A person at ${this.brand.name()} looks at the photo you sent and approves it or tells you what to change. We will email you when it is done.`, confirmLabel: 'Ask for a check' }).subscribe(() => {
      this.asking.set(true);
      this.api
        .requestReview()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (response) => {
            this.asking.set(false);
            this.settle(response.data);
          },
          error: (error: HttpErrorResponse) => {
            this.asking.set(false);
            this.problem.set(this.messageOf(error));
          },
        });
    });
  }

  /**
   * Still signing up (2026-12-26): the ID comes before the email, so a
   * confirmed ID leads to the email code, not into the portal.
   */
  readonly signingUp = computed(() => !!this.auth.activeAccount()?.signupSession);

  continue(): void {
    if (this.signingUp()) {
      this.auth.leaveSignUpSession();
      return;
    }
    void this.router.navigateByUrl(this.auth.homeRoute());
  }

  signOut(): void {
    this.auth.logOut();
  }

  private settle(state: IIdentityState): void {
    this.state.set(state);
    if (state.status === 'PENDING_REVIEW') {
      this.auth.setIdentityRequired(true, 'PENDING_REVIEW');
      this.stage.set('review');
      return;
    }
    if (!state.required) {
      const verified = state.status === 'VERIFIED';
      this.auth.setIdentityRequired(false, verified ? 'VERIFIED' : null);
      // Never held (an account from before the check, or the check is off):
      // nothing to do here.
      if (!verified) {
        this.continue();
        return;
      }
      this.stage.set('confirmed');
      return;
    }
    this.auth.setIdentityRequired(true, 'REQUIRED');
    this.stage.set('pick');
  }

  private messageOf(error: HttpErrorResponse): string {
    const body = error.error as { message?: string | string[] } | null;
    const message = Array.isArray(body?.message) ? body?.message.join(' ') : body?.message;
    if (error.status === 0)
      return 'You seem to be offline. Check your connection and send it again.';
    return message || 'Something went wrong. Please try again.';
  }

  private dropPreview(): void {
    const url = this.preview();
    if (url) URL.revokeObjectURL(url);
    this.preview.set(null);
  }
}

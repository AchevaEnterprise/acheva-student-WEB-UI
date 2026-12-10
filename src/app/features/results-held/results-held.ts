import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';

import { ResultsAccessService } from '../../core/services/results-access';

/**
 * Where the Results page sends a student whose results are held by school
 * fees (the user, 2026-12-10). Inside the shell: the rest of the portal is
 * open, and paying is one tap away.
 */
@Component({
  selector: 'app-results-held',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './results-held.html',
  styleUrl: './results-held.scss',
})
export class ResultsHeld implements OnInit {
  private readonly accessService = inject(ResultsAccessService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly access = this.accessService.access;
  readonly checking = signal(false);
  readonly stillHeld = signal(false);

  ngOnInit(): void {
    this.check(false);
  }

  /** Ask again — after a payment, the results open at once. */
  check(userAsked = true): void {
    this.checking.set(true);
    this.accessService
      .check()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (access) => {
          this.checking.set(false);
          if (access.open) {
            void this.router.navigateByUrl('/results');
            return;
          }
          this.stillHeld.set(userAsked);
        },
        error: () => this.checking.set(false),
      });
  }
}

import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { SemesterEnum } from '../../../../core/models/school.model';
import { IResult } from '../../../../core/models/student.model';
import { UppercasePipe } from '../../../../core/pipes/uppercase.pipe';
import { missingMarksLabel } from '../../../../core/utility/missing-marks';
import { EntryNotes, IEntryNotesData } from '../../../../shared/entry-notes/entry-notes';
import { EmptyState } from '../../../../shared/empty-state/empty-state';
import { Skeleton } from '../../../../shared/skeleton/skeleton';
import { StatusBadge } from '../../../../shared/status-badge/status-badge';
import { AuthenticationService } from '../../../auth/services/auth.service';
import { ViewportService } from '../../../../core/services/viewport';

interface ResultViewData {
  fullName: string;
  school: string;
  department: string;
  faculty: string;
  registrationNumber: string;
}
/**
 * "Mathematics Department" → "Department of Mathematics". The template used
 * to prefix "DEPARTMENT OF" to a name that already ends in "Department",
 * printing "DEPARTMENT OF MATHEMATICS DEPARTMENT".
 */
function departmentHeading(name: string): string {
  const trimmed = name.trim();
  if (!trimmed || /^department\b/i.test(trimmed)) return trimmed;
  return `Department of ${trimmed.replace(/\s+department$/i, '')}`;
}

@Component({
  selector: 'app-result-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatusBadge, EmptyState, UppercasePipe, CommonModule, Skeleton],
  templateUrl: './result-view.html',
  styleUrl: './result-view.scss',
})
export class ResultView {
  private readonly authService = inject(AuthenticationService);
  private readonly dialog = inject(MatDialog);
  readonly isMobile = inject(ViewportService).isMobile;
  results = input<IResult[]>([]);
  gpa = input<number>();
  semester = input<SemesterEnum>();
  loading = input<boolean>();

  /** Drives the footnote explaining why a listed score is not in the GPA. */
  readonly hasPendingRegistration = computed(() =>
    this.results().some((result) => result.awaitingRegistrationDecision)
  );

  /** Any score with a missing part — the note under the table explains the tag. */
  readonly hasMissingMarks = computed(() =>
    this.results().some((result) => (result.missingMarks ?? []).length > 0)
  );

  /** Is this part of the score marked missing (a lost script or score)? */
  partMissing(result: IResult, part: 'TEST' | 'LAB' | 'EXAM'): boolean {
    return (result.missingMarks ?? []).includes(part);
  }

  missingTitle(result: IResult): string {
    return `${missingMarksLabel(result.missingMarks)} — tap for details`;
  }

  /** A Missing or Moderated tag: what it means, in full (2026-12-09). */
  openNotes(result: IResult): void {
    const data: IEntryNotesData = { entryId: result._id };
    this.dialog.open(EntryNotes, { width: '36rem', maxWidth: '95vw', data });
  }

  resultData = computed<ResultViewData>(() => {
    this.results();
    const { fullName, department, faculty, school, registrationNumber } =
      this.authService.activeAccount()!;

    return {
      fullName: fullName ?? '',
      department: departmentHeading(department?.name ?? ''),
      faculty: faculty?.name ?? '',
      registrationNumber: registrationNumber ?? '',
      school: school?.name ?? '',
    };
  });
}

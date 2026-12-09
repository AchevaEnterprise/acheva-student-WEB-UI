import { DatePipe, TitleCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';

import { IEntryNotes, INoteActor, INoteScores } from '../../core/models/entry-notes.model';
import { StudentService } from '../../core/services/student';
import { Button } from '../form/button/button';

export interface IEntryNotesData {
  readonly entryId: string;
}

const SCORE_COLUMNS = ['test', 'lab', 'exam', 'total', 'grade'] as const;

/**
 * The window a tag on one of the student's scores opens (2026-12-09): why a
 * score is Missing, and how a Moderated score came to be. A hand-kept copy of
 * the staff portal's `@shared/components/entry-notes` — change one, change
 * both.
 */
@Component({
  selector: 'app-entry-notes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatDialogModule, Button, DatePipe, TitleCasePipe],
  templateUrl: './entry-notes.html',
  styleUrl: './entry-notes.scss',
})
export class EntryNotes implements OnInit {
  private readonly dialogRef = inject(MatDialogRef<EntryNotes>);
  private readonly students = inject(StudentService);
  private readonly destroyRef = inject(DestroyRef);
  readonly data = inject<IEntryNotesData>(MAT_DIALOG_DATA);

  readonly notes = signal<IEntryNotes | null>(null);
  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly columns = SCORE_COLUMNS;

  ngOnInit(): void {
    this.students
      .getEntryNotes(this.data.entryId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (notes) => {
          this.notes.set(notes);
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  score(
    scores: Partial<INoteScores> | null | undefined,
    column: (typeof SCORE_COLUMNS)[number]
  ): string {
    const value = scores?.[column];
    return value === null || value === undefined ? '—' : String(value);
  }

  /** "Dr. Ada Obi · HOD MTH" — the office once, never twice. */
  who(actor: INoteActor | null): string {
    if (!actor) return '';
    return actor.office && actor.office !== actor.name
      ? `${actor.name} · ${actor.office}`
      : actor.name;
  }

  scopeLabel(scope: string): string {
    if (scope === 'CROSS_DEPARTMENT') return 'Across departments';
    if (scope === 'INTERNAL') return 'Within the department';
    return '';
  }

  semesterLabel(semester: string): string {
    return semester
      .replace('1ST SEMESTER', 'First semester')
      .replace('2ND SEMESTER', 'Second semester')
      .replace('3RD SEMESTER', 'Third semester');
  }

  close(): void {
    this.dialogRef.close();
  }
}

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, forkJoin, Subscription } from 'rxjs';
import { ToastService } from '../../core/utility/toast.service';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { Button } from '../../shared/form/button/button';
import { Skeleton } from '../../shared/skeleton/skeleton';
import { TranscriptExportService } from '../transcript/export/transcript-export.service';
import { ITranscript, ITranscriptSemester } from '../transcript/models/transcript.model';
import { AlumniService, IAlumnusProfile } from './alumni.service';
import { keepFresh } from '../../core/live-data';

/**
 * An alumnus's results (2026-12-21): who they are — "Alumni" where a
 * student's page shows a level and a Course Advisor — then every session,
 * each semester's courses, its GPA and the running CGPA, all as the server
 * worked them out. "Download PDF" issues a copy with a serial and QR, the
 * same document a student downloads.
 */
@Component({
  selector: 'app-alumni-record',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, EmptyState, Skeleton],
  templateUrl: './alumni-record.html',
  styleUrl: './alumni-record.scss',
})
export class AlumniRecord implements OnInit {
  private readonly alumni = inject(AlumniService);
  private readonly exporter = inject(TranscriptExportService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly failed = signal(false);
  readonly downloading = signal(false);
  readonly profile = signal<IAlumnusProfile | null>(null);
  readonly record = signal<ITranscript | null>(null);

  readonly hasResults = computed(() => (this.record()?.sessions.length ?? 0) > 0);
  readonly courseCount = computed(
    () =>
      this.record()?.sessions.reduce(
        (sum, session) =>
          sum + session.semesters.reduce((n, semester) => n + semester.courses.length, 0),
        0
      ) ?? 0
  );
  /** The notice that says where the grades came from, first; any others after. */
  readonly notices = computed(() => this.record()?.notices ?? []);

  private request?: Subscription;

  constructor() {
    keepFresh(() => this.load(true));
  }

  ngOnInit(): void {
    this.load();
  }

  load(quiet = false): void {
    const loud = !quiet || this.loading();
    this.request?.unsubscribe();
    if (loud) {
      this.loading.set(true);
      this.failed.set(false);
    }
    this.request = forkJoin({ me: this.alumni.me(), record: this.alumni.record() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ me, record }) => {
          this.profile.set(me.data);
          this.record.set(record.data);
          this.failed.set(false);
          this.loading.set(false);
        },
        error: () => {
          if (!loud) return;
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }

  semesterHeading(semester: ITranscriptSemester): string {
    const label = semester.label ? `${titleCase(semester.label)} semester` : semester.semester;
    const level = semester.level
      ? /^\d+$/.test(semester.level)
        ? `${semester.level} Level`
        : semester.level
      : '';
    return [label, level].filter(Boolean).join(' · ');
  }

  gpa(value: number): string {
    return value.toFixed(2);
  }

  async download(): Promise<void> {
    if (this.downloading()) return;
    this.downloading.set(true);
    try {
      const issued = (await firstValueFrom(this.alumni.issue())).data;
      const qrDataUrl = await this.exporter.qrDataUrl(issued.verifyUrl);
      await this.exporter.downloadPdf(issued.transcript, {
        serial: issued.serial,
        verifyUrl: issued.verifyUrl,
        qrDataUrl,
      });
      this.toast.showNotification(
        'success',
        'Results downloaded',
        `Serial ${issued.serial}. Anyone you give this to can check it at verify.acheva.app.`
      );
    } catch {
      this.toast.showNotification(
        'error',
        'Could not prepare your results',
        'Something went wrong building the document. Please try again.'
      );
    } finally {
      this.downloading.set(false);
    }
  }
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

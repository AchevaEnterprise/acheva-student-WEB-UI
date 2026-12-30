import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize, forkJoin, Subscription } from 'rxjs';
import { LevelsEnum, SemesterEnum } from '../../core/models/school.model';
import { IResult, IStudentResult } from '../../core/models/student.model';
import { StudentService } from '../../core/services/student';
import { ResultPreview } from './components/result-preview/result-preview';
import { ResultView } from './components/result-view/result-view';
import { IResultSessions, ResultsList } from './components/results-list/results-list';
import { ViewportService } from '../../core/services/viewport';
import { levelLabel } from '../../core/utility/standing-label';
import { keepFresh } from '../../core/live-data';

export interface IStudentResultSemesterRecords {
  firstSemsterResult: IStudentResult | null;
  secondSemesterResult: IStudentResult | null;
}

@Component({
  selector: 'app-results',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ResultsList, ResultView, ResultPreview],
  templateUrl: './results.html',
  styleUrl: './results.scss',
})
export class Results {
  private readonly studentService = inject(StudentService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Phone: the list, or one level's results (from the address bar). */
  readonly isMobile = inject(ViewportService).isMobile;
  readonly openLevel = signal<string | null>(null);
  readonly openLevelLabel = computed(() => levelLabel(this.openLevel()));
  readonly semesterOptions = [
    { value: SemesterEnum.FIRST, label: '1st Semester' },
    { value: SemesterEnum.SECOND, label: '2nd Semester' },
  ];

  constructor() {
    // Only once a level is open: before that there is nothing to read again.
    keepFresh(() => {
      if (this.filter().session) this.getResult(true);
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((params) => {
      const level = params.get('level');
      const session = params.get('session');
      this.openLevel.set(level && session ? level : null);
      if (
        level &&
        session &&
        (level !== this.filter().level ||
          session !== this.filter().session ||
          !this.preview().length)
      ) {
        this.filter.set({ session, level: level as LevelsEnum });
        this.getResult();
      }
    });
  }

  GPA = signal<number>(0);
  preview = signal<IResult[]>([]);
  semester = signal<SemesterEnum>(SemesterEnum.FIRST);

  results = signal<IStudentResultSemesterRecords>({
    firstSemsterResult: null,
    secondSemesterResult: null,
  });

  loading = signal(false);
  /** The newest request: an older answer never lands over it. */
  private request?: Subscription;

  filter = signal({
    session: '',
    level: LevelsEnum.YEAR_ONE,
  });

  getResult(quiet = false) {
    const loud = !quiet || this.loading();
    this.request?.unsubscribe();
    this.loading.set(loud);
    const { session, level } = this.filter();

    const semesterResults = [
      this.studentService.getResults(level, session, SemesterEnum.FIRST),
      this.studentService.getResults(level, session, SemesterEnum.SECOND),
    ];

    this.request = forkJoin(semesterResults)
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: ([firstSemesterResult, secondSemesterResult]) => {
          // Open on the semester that has results: a level published only
          // for the 2nd semester used to open on an empty 1st-semester sheet
          // ("No records exist…"), and the semester label kept whatever the
          // previous level had shown.
          // A refresh stays on the semester being read, while it has results.
          const first = !!firstSemesterResult.data.results?.length;
          const second = !!secondSemesterResult.data.results?.length;
          const reading = !loud && this.semester() === SemesterEnum.SECOND;
          const openSecond = second && (!first || reading);
          const shown = openSecond ? secondSemesterResult.data : firstSemesterResult.data;
          this.GPA.set(shown.gpa);
          this.preview.set(shown.results);
          this.semester.set(openSecond ? SemesterEnum.SECOND : SemesterEnum.FIRST);

          // A new object, so the preview panel (an input) sees the change.
          this.results.set({
            firstSemsterResult: firstSemesterResult.data,
            secondSemesterResult: secondSemesterResult.data,
          });
        },
        // The interceptor says why, or keeps quiet for a refresh.
        error: () => undefined,
      });
  }

  viewResult(sessionData: IResultSessions) {
    const { session, level } = sessionData;
    if (this.isMobile()) {
      // The address bar drives the phone's detail screen (and its back gesture).
      void this.router.navigate([], { relativeTo: this.route, queryParams: { level, session } });
      return;
    }
    this.filter.update((filter) => {
      filter.session = session;
      filter.level = level;

      return filter;
    });

    this.getResult();
  }

  getSemesterResult(studentResult: IStudentResult & { semester: SemesterEnum }) {
    const { gpa, results, semester } = studentResult;
    this.GPA.set(gpa);
    this.semester.set(semester);
    this.preview.set(results);
  }

  closeLevel(): void {
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  hasSemester(semester: SemesterEnum): boolean {
    const records = this.results();
    const record =
      semester === SemesterEnum.FIRST ? records.firstSemsterResult : records.secondSemesterResult;
    return !!record?.results?.length;
  }

  showSemester(semester: SemesterEnum): void {
    const records = this.results();
    const record =
      semester === SemesterEnum.FIRST ? records.firstSemsterResult : records.secondSemesterResult;
    if (record) this.getSemesterResult({ ...record, semester });
  }
}

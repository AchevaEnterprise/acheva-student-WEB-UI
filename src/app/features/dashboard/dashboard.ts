import { standingLabel } from '../../core/utility/standing-label';
import { ViewportService } from '../../core/services/viewport';
import { TitleCasePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  model,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { IAnalytics, LevelsEnum, SemesterEnum } from '../../core/models/school.model';
import { GreetingPipe } from '../../core/pipes/greeting.pipe';
import { AcademicTerm } from '../../shared/academic-term/academic-term';
import { Card } from '../../shared/card/card';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { Skeleton } from '../../shared/skeleton/skeleton';
import { AuthenticationService } from '../auth/services/auth.service';
import { AnalyticsCard } from './components/analytics-card/analytics-card';
import { Chart } from './components/chart/chart';

import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatTableModule } from '@angular/material/table';
import { Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { INotification } from '../../core/models/notification.model';
import { StudentService } from '../../core/services/student';
import { AppState } from '../../core/store/app.state';
import { notificationSelector } from '../../core/store/notification/notification.selector';
import { selectProfile } from '../../core/store/profile/profile.selector';
import { Button } from '../../shared/form/button/button';
import { formatNaira } from '../../core/naira';
import { DuesService } from '../dues/services/dues.service';
import { ISegmentSwitcher } from '../../shared/segment-switcher/segment-switcher';
import { Activity } from './components/activity/activity';
import { FeaturesService } from '../../core/features/features.service';
import { EMPTY, Subscription, switchMap } from 'rxjs';
import { keepFresh } from '../../core/live-data';

@Component({
  selector: 'app-dashboard',
  // Mandatory on every component in this app, per the house rules — it was
  // the only feature page without it.
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AnalyticsCard,
    Card,
    Chart,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    EmptyState,
    MatDatepickerModule,
    // Activity,
    MatTableModule,
    MatMenuModule,
    TitleCasePipe,
    GreetingPipe,
    Button,
    Activity,
    Skeleton,
    AcademicTerm,
  ],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard implements OnInit {
  private readonly authService = inject(AuthenticationService);
  private readonly studentService = inject(StudentService);
  private readonly router = inject(Router);
  private readonly store = inject(Store<AppState>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly duesService = inject(DuesService);
  private readonly features = inject(FeaturesService);

  /** Departmental dues, where the university collects them through Acheva (white-label §7). */
  readonly duesOn = computed(() => this.features.allows('dues'));

  /** The figures on the cards, without the dues card where dues are off. */
  readonly cards = computed(() =>
    this.analtyics().filter((card) => card.label !== 'Departmental Dues' || this.duesOn())
  );

  analtyics = signal<IAnalytics[]>([
    {
      label: 'Results',
      count: 0,
      iconSrc: 'icons/general/result-analytics-icon.svg',
      infoLabel: 'Results published by the CA',
    },
    {
      label: 'Departmental Dues',
      count: '—',
      iconSrc: 'icons/general/departmental-due-icon.svg',
      infoLabel: 'Still outstanding this session',
    },
  ]);

  displayedColumns: string[] = [
    'courseCode',
    'courseTitle',
    'session',
    'department',
    'faculty',
    'uploadedDate',
    'sentDate',
    'actions',
  ];
  dataSource = signal<unknown[]>([]);
  /** Formatted outstanding dues for the active session; null when nothing is owed. */
  duesOutstanding = signal<string | null>(null);
  session = signal<string>('');
  duesSession = signal<string>('');
  cgpa = signal<number>(0);
  /** Why results are held by school fees (2026-12-10); null when they are open. */
  resultsHeld = signal<string | null>(null);

  semesterOptions = signal<{ label: string; value: string }[]>([
    { label: '1st Semester', value: SemesterEnum.FIRST },
    { label: '2nd Semester', value: SemesterEnum.SECOND },
    // { label: '3rd Semester', value: SemesterEnum.THIRD },
  ]);

  segments = signal<ISegmentSwitcher[]>([
    {
      label: '100L',
      value: LevelsEnum.YEAR_ONE,
    },
    {
      label: '200L',
      value: LevelsEnum.YEAR_TWO,
    },
    {
      label: '300L',
      value: LevelsEnum.YEAR_THREE,
    },
    {
      label: '400L',
      value: LevelsEnum.YEAR_FOUR,
    },
    {
      label: '500L',
      value: LevelsEnum.YEAR_FIVE,
    },
    {
      label: '600L',
      value: LevelsEnum.YEAR_SIX,
    },
  ]);

  activeSegment = signal<ISegmentSwitcher>(this.segments()[0]);
  selectedCalendarDate = model<number>(Date.now());
  segmentCardLabel = signal<string>('Access your recent drafts from here');
  segmentCardIconSrc = signal<string>('icons/general/draft-icon.svg');

  activeAccount = this.authService.activeAccount;
  /** "300 Level", "Extra Year 1" or "Graduated". */
  readonly standing = computed(() => standingLabel(this.activeAccount()));
  readonly isMobile = inject(ViewportService).isMobile;
  chart = signal<{ courseCode: string; total: number }[]>([]);
  SemesterEnum = SemesterEnum;
  activities = signal<INotification[]>([]);

  /**
   * Newest first by default. The dropdown beside "Recent Activity" offered
   * these two options and was bound to nothing — it changed on screen and
   * the list never moved. Mirrors the staff dashboard.
   */
  activitySort = signal<'newest' | 'oldest'>('newest');

  readonly sortedActivities = computed(() => {
    const rows = [...this.activities()];
    const newest = this.activitySort() === 'newest';
    return rows.sort((a, b) => {
      const left = new Date(a.createdAt).getTime();
      const right = new Date(b.createdAt).getTime();
      return newest ? right - left : left - right;
    });
  });

  setActivitySort(order: 'newest' | 'oldest'): void {
    this.activitySort.set(order);
  }

  /** Drive the dashboard skeletons while the analytics + performance load. */
  loadingAnalytics = signal(true);
  loadingChart = signal(true);

  /** The newest requests: an older answer never lands over a newer one. */
  private figures?: Subscription;
  private chartRequest?: Subscription;
  /** The semester the chart shows. */
  private chartSemester = SemesterEnum.FIRST;

  /** The department + level the figures on screen were loaded for. */
  private loadedFor: string | null = null;

  constructor() {
    keepFresh(() => {
      this.getAnalytics(true);
      this.getPerformance(this.chartSemester, true);
    });
    /**
     * Reload the figures when the student's department or level changes
     * under them — a transfer taking effect while the dashboard is open.
     * The header follows `activeAccount` on its own; the dues and the chart
     * were fetched once, for the department they had just left.
     *
     * `untracked` so the reload's own signal writes cannot re-trigger this.
     */
    effect(() => {
      const account = this.activeAccount();
      const placement = `${account?.department?._id ?? ''}|${account?.level ?? ''}`;
      untracked(() => {
        if (this.loadedFor !== null && this.loadedFor !== placement) {
          this.getAnalytics();
          this.getPerformance(this.chartSemester);
        }
        this.loadedFor = placement;
      });
    });
  }

  switchSegment(switchValue: ISegmentSwitcher['value']) {
    this.activeSegment.update(() =>
      this.segments().find((segment: ISegmentSwitcher) => segment.value === switchValue)!
    );

    this.getStudentResult(switchValue);
  }

  ngOnInit(): void {
    /**
     * `profile` is NULL until the store has loaded it, and the store emits
     * immediately on subscribe — so this threw
     * `Cannot destructure property 'cgpa' of 'result.profile' as it is null`
     * on every single dashboard load, before any data arrived.
     *
     * The `as { cgpa: number }` is what hid it: the assertion told the
     * compiler the value was always there, so the one check that would have
     * caught this was switched off by hand. Read it defensively instead.
     */
    this.store
      .select(selectProfile)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.cgpa.set(result?.profile?.cgpa ?? 0);
          this.resultsHeld.set(
            result?.profile?.resultsHeld
              ? (result.profile.resultsHeldReason ??
                  'Your results are held until you pay your school fees.')
              : null
          );
        },
      });

    const session = this.activeAccount()?.session;
    this.session.set(session!);
    this.getAnalytics();
    this.getPerformance();
    // this.getStudentResult(LevelsEnum.YEAR_ONE);
    this.getActivities();
  }

  getAnalytics(quiet = false) {
    const loud = !quiet || this.loadingAnalytics();
    // Both in one container: dropping it drops the two requests together.
    this.figures?.unsubscribe();
    this.figures = new Subscription();
    if (loud) this.loadingAnalytics.set(true);
    const analytics = this.studentService
      .getAnalytics()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resp) => {
          const { results } = resp.data;
          this.setCard('Results', results);
        },
        complete: () => this.loadingAnalytics.set(false),
        error: () => this.loadingAnalytics.set(false),
      });
    this.figures.add(analytics);

    // Dues come from the dues ledger itself. `/students/analytics` hard-codes
    // `departmentalDues: 0, hasPaidDues: false`, so every student — paid or
    // not — saw "₦0" and a red "pay your dues to access your results" (results
    // are not gated by dues at all).
    // Asked only once the university's switches are known: with dues off
    // the API refuses the read, and there is nothing to show.
    const dues = this.features
      .ready()
      .pipe(
        switchMap(() => (this.features.allows('dues') ? this.duesService.standing() : EMPTY)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (resp) => {
          const outstanding = resp.data.standing?.outstandingKobo ?? 0;
          this.setCard('Departmental Dues', resp.data.standing ? formatNaira(outstanding) : '—');
          this.duesSession.set(resp.data.activeSession);
          this.duesOutstanding.set(outstanding > 0 ? formatNaira(outstanding) : null);
        },
        error: () => undefined,
      });
    this.figures.add(dues);
  }

  private setCard(label: string, count: number | string) {
    this.analtyics.update((cards: IAnalytics[]) =>
      cards.map((card) => (card.label === label ? { ...card, count } : card))
    );
  }

  getPerformance(semester = SemesterEnum.FIRST, quiet = false) {
    const { session, level } = this.activeAccount()!;

    this.chartSemester = semester;
    this.chartRequest?.unsubscribe();
    if (!quiet) this.loadingChart.set(true);
    this.chartRequest = this.studentService
      .getResults(level!, session!, semester)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resp) => {
          const result = resp.data.results?.map((perf) => ({
            courseCode: perf.courseCode,
            total: perf.total,
          }));
          this.chart.set(result);
        },
        complete: () => this.loadingChart.set(false),
        error: () => this.loadingChart.set(false),
      });
  }

  getStudentResult(_: LevelsEnum) {
    this.studentService
      .getMyResult()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (resp) => {
          console.warn('Table: ', resp.data);
        },
      });
  }

  payResultFee() {
    this.router.navigate(['/dues']);
  }

  paySchoolFees() {
    this.router.navigate(['/school-fees']);
  }

  getActivities() {
    this.store
      .select(notificationSelector)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (notifications) => {
          this.activities.set(notifications);
        },
      });
  }
}

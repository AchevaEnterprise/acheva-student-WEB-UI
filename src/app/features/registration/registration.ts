import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { TitleCasePipe, DatePipe } from '@angular/common';
import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Subscription } from 'rxjs';
import {
  IMyRegistration,
  IRegistrationEntry,
  RANDOM_PICK_PREFIX,
  RegistrationService,
} from './registration.service';
import { MatDialog } from '@angular/material/dialog';
import { Confirmation, confirmFirst, IConfirmationData } from '../../shared/confirmation/confirmation';
import { keepFresh } from '../../core/live-data';

interface IElectiveGroupView {
  group: string;
  registered: IRegistrationEntry | null;
  options: readonly {
    courseId: string;
    label: string;
    isCurrent: boolean;
  }[];
  /** courseId chosen in the dropdown, staged until Swap is pressed. */
  selection: string;
}

/**
 * Course Registration (student view). Registration is compulsory (the user,
 * 2026-12-12): once the student's school fees clear the semester, Acheva
 * registers their courses — compulsory ones, their option's, electives at
 * random, carry-overs. This page shows what was registered and, while the
 * registration window is open, lets them change the electives. Swaps are one
 * request (drop + add) so group minimums always hold.
 */
@Component({
  selector: 'app-registration',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TitleCasePipe, DatePipe, RouterLink, MatFormFieldModule, MatSelectModule],
  templateUrl: './registration.html',
  styleUrl: './registration.scss',
})
export class Registration implements OnInit {
  private readonly registrationService = inject(RegistrationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = inject(MatDialog);

  loading = signal(true);
  acting = signal(false);
  data = signal<IMyRegistration | null>(null);
  message = signal<{ kind: 'ok' | 'error'; text: string } | null>(null);

  readonly registration = computed(() => this.data()?.registration ?? null);
  readonly grace = computed(() => this.data()?.grace ?? null);

  /**
   * Courses excused in an earlier semester. They cost the student nothing on
   * their CGPA, but they are still owed — shown plainly so the obligation is
   * never a surprise at graduation.
   */
  readonly activeEntries = computed(() =>
    (this.registration()?.entries ?? []).filter((entry) => entry.status === 'REGISTERED')
  );

  /**
   * Courses this semester had no room for: failed courses come first and
   * the load stops at 24 units (2026-12-13). They are registered for the
   * student in the next session.
   */
  readonly pushedEntries = computed(() =>
    (this.registration()?.entries ?? []).filter(
      (entry) => entry.status === 'DROPPED' && entry.deferred === true
    )
  );

  /** Owed from earlier semesters — not the ones pushed from this one. */
  readonly excusedCourses = computed(() => {
    const pushedHere = new Set(this.pushedEntries().map((entry) => String(entry.course)));
    return (this.data()?.excusedCourses ?? []).filter((row) => !pushedHere.has(row.courseId));
  });

  /** Where the pushed courses go, e.g. "2026/2027". */
  readonly pushedTo = computed(
    () => this.pushedEntries().find((entry) => entry.deferredToSession)?.deferredToSession ?? null
  );

  readonly siwesUnits = computed(() => {
    const registration = this.registration();
    return registration ? registration.totalUnits - registration.nonSiwesUnits : 0;
  });

  /** Grouped electives with their swap options. */
  readonly electiveGroups = computed<IElectiveGroupView[]>(() => {
    const data = this.data();
    if (!data?.registration) return [];
    const groups = new Map<string, IElectiveGroupView>();

    for (const option of data.electiveOptions) {
      if (!option.electiveGroup) continue;
      const view = groups.get(option.electiveGroup) ?? {
        group: option.electiveGroup,
        registered: null,
        options: [],
        selection: '',
      };
      const registered = this.activeEntries().find(
        (entry) => String(entry.course) === option.course._id
      );
      if (registered) view.registered = registered;
      view.options = [
        ...view.options,
        {
          courseId: option.course._id,
          label: `${option.course.courseCode} — ${option.course.courseTitle} (${option.units}u)`,
          isCurrent: !!registered,
        },
      ];
      groups.set(option.electiveGroup, view);
    }
    return [...groups.values()];
  });

  /** Ungrouped electives the student may add freely (within bounds). */
  readonly optionalElectives = computed(() => {
    const data = this.data();
    if (!data?.registration) return [];
    const registeredIds = new Set(this.activeEntries().map((entry) => String(entry.course)));
    return data.electiveOptions
      .filter((option) => !option.electiveGroup)
      .map((option) => ({
        courseId: option.course._id,
        code: option.course.courseCode,
        title: option.course.courseTitle,
        units: option.units,
        registered: registeredIds.has(option.course._id),
      }));
  });

  // ── Not registered yet ───────────────────────────────────────────────

  /**
   * Why there is no registration. Registration is compulsory and done FOR
   * the student once their school fees clear the semester (2026-12-12), so
   * there is no form to fill — only the reason, and the way to pay.
   */
  readonly notRegistered = computed(() => this.data()?.notRegistered ?? null);
  readonly blockedByFees = computed(() => this.notRegistered()?.blockedBy === 'SCHOOL_FEES');

  /** Electives Acheva chose at random — worth a line saying they can change. */
  readonly randomPicks = computed(() =>
    this.activeEntries().filter((entry) => (entry.note ?? '').startsWith(RANDOM_PICK_PREFIX))
  );

  readonly registeredByAcheva = computed(() => this.registration()?.source === 'AUTO');

  private request?: Subscription;

  constructor() {
    keepFresh(() => this.load(true));
  }

  ngOnInit(): void {
    this.load();
  }

  private load(quiet = false): void {
    const loud = !quiet || this.loading();
    this.request?.unsubscribe();
    this.loading.set(loud);
    this.request = this.registrationService
      .me()
      .pipe(
        finalize(() => this.loading.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (resp) => this.data.set(resp.data),
        error: () => {
          if (!loud) return;
          this.message.set({
            kind: 'error',
            text: 'Could not load your registration.',
          });
        },
      });
  }

  /** The course the group's dropdown shows: the one registered now. */
  currentCourse(group: IElectiveGroupView): string {
    return group.options.find((option) => option.isCurrent)?.courseId ?? '';
  }

  swap(group: IElectiveGroupView, change: MatSelectChange): void {
    const target = String(change.value ?? '');
    if (!target || !group.registered || target === String(group.registered.course)) {
      return;
    }
    const current = this.currentCourse(group);
    const label = (id: string) => group.options.find((option) => option.courseId === id)?.label ?? 'this course';
    const asked = this.dialog.open<Confirmation, IConfirmationData, boolean>(Confirmation, {
      autoFocus: false,
      data: {
        title: 'Swap this elective?',
        message: `${label(current)} comes off your registration and ${label(target)} goes on.`,
        confirmLabel: 'Swap',
      },
    });
    asked.afterClosed().subscribe((yes) => {
      if (yes !== true) {
        change.source.value = current;
        return;
      }
      this.swapNow(group, target, current, change);
    });
  }

  private swapNow(group: IElectiveGroupView, target: string, current: string, change: MatSelectChange): void {
    if (!group.registered) return;
    this.mutate(
      {
        drop: [{ courseId: String(group.registered.course) }],
        add: [{ courseId: target }],
      },
      'Elective swapped.',
      // A refused swap leaves the registration as it was, so the box must
      // show the registered course again, not the one just picked.
      () => (change.source.value = current)
    );
  }

  addOptional(courseId: string): void {
    const course = this.optionalElectives().find((option) => option.courseId === courseId);
    confirmFirst(this.dialog, {
      title: `Add ${course?.code ?? 'this course'}?`,
      message: `It goes on your registration${course ? ` and adds ${course.units} units to your load` : ''}.`,
      confirmLabel: 'Add',
    }).subscribe(() => this.mutate({ add: [{ courseId }] }, 'Elective added.'));
  }

  dropOptional(courseId: string): void {
    const course = this.optionalElectives().find((option) => option.courseId === courseId);
    confirmFirst(this.dialog, {
      title: `Drop ${course?.code ?? 'this course'}?`,
      message: 'It comes off your registration. You can add it again while registration is open.',
      confirmLabel: 'Drop',
      destructive: true,
    }).subscribe(() => this.mutate({ drop: [{ courseId }] }, 'Elective dropped.'));
  }

  private mutate(
    body: { add?: { courseId: string }[]; drop?: { courseId: string }[] },
    okText: string,
    onError?: () => void
  ): void {
    this.acting.set(true);
    this.message.set(null);
    this.registrationService
      .editElectives(body)
      .pipe(
        finalize(() => this.acting.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (resp) => {
          this.data.set(resp.data);
          this.message.set({ kind: 'ok', text: okText });
        },
        error: (err: { error?: { message?: string } }) => {
          onError?.();
          this.message.set({
            kind: 'error',
            text: err?.error?.message ?? 'The change was not allowed.',
          });
        },
      });
  }

  entryTypeClass(entry: IRegistrationEntry): string {
    return `sreg-type sreg-type--${entry.type.toLowerCase()}`;
  }

  statusLabel(): string {
    switch (this.registration()?.status) {
      case 'ACTIVE':
        return 'Registered';
      case 'PENDING_CA_APPROVAL':
        return 'Awaiting Course Advisor approval';
      case 'NEEDS_ATTENTION':
        return 'Being reviewed by your Course Advisor';
      default:
        return '';
    }
  }
}

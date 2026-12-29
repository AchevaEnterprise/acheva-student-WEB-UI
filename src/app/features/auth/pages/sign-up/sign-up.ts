import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatRippleModule } from '@angular/material/core';
import { MatFormFieldModule, MatPrefix, MatSuffix } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { NavigationExtras, Router, RouterLink } from '@angular/router';
import { Store } from '@ngrx/store';
import { debounceTime, distinctUntilChanged, finalize, Subscription, tap } from 'rxjs';
import { IDepartment, IFaculty, ISchool, LevelsEnum } from '../../../../core/models/school.model';
import {
  describeRegistrationNumberLength,
  registrationNumberProblem,
} from '../../../../core/registration-number-format';
import { AppState } from '../../../../core/store/app.state';
import {
  loadDepartments,
  loadFaculties,
  loadSchools,
} from '../../../../core/store/school/school.action';
import {
  departmentsSelector,
  facultiesSelector,
  schoolsSelector,
} from '../../../../core/store/school/school.selector';
import { ToastService } from '../../../../core/utility/toast.service';
import { UtilityService } from '../../../../core/utility/utility.service';
import { Button } from '../../../../shared/form/button/button';
import { Svg } from '../../../../shared/svg/svg';
import { AuthBanner } from '../../components/auth-banner/auth-banner';
import {
  PasswordValidity,
  STRONG_PASSWORD,
} from '../../components/password-validity/password-validity';
import { isSignUpSession, ISignUp } from '../../models/auth.model';
import { AuthenticationService } from '../../services/auth.service';
import { signUpProblem, unfinishedSignUp } from '../../utils/sign-up-problem';
import { BrandService } from '../../../../core/brand/brand.service';
import { BrandLogo } from '../../../../shared/brand-logo/brand-logo';
import { BrandFooter } from '../../../../shared/brand-footer/brand-footer';

@Component({
  selector: 'app-sign-up',
  imports: [
    BrandFooter,
    BrandLogo,
    RouterLink,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatRippleModule,
    MatIconModule,
    MatSelectModule,
    Svg,
    AuthBanner,
    MatSuffix,
    MatPrefix,
    Button,
    PasswordValidity,
    MatProgressSpinner,
  ],
  templateUrl: './sign-up.html',
  styleUrl: './sign-up.scss',
})
export class SignUp implements OnInit, OnDestroy {
  protected readonly brand = inject(BrandService);
  private readonly authService = inject(AuthenticationService);
  private readonly toast = inject(ToastService);
  private readonly store = inject(Store<AppState>);

  private readonly utilsService = inject(UtilityService);
  private readonly router = inject(Router);

  isLoading = signal(false);
  loadingProfile = signal(false);
  /** Why the last try did not go through; stays above the button until the next. */
  readonly problem = signal<string | null>(null);

  schoolsOptions = signal<ISchool[]>([]);
  facultiesOptions = signal<IFaculty[]>([]);
  departmentsOptions = signal<IDepartment[]>([]);
  admissionYearOptions = signal<string[]>(this.utilsService.generateAdmissionYear());

  levelOptions = signal<{ label: string; value: LevelsEnum }[]>([
    {
      label: '100 Level',
      value: LevelsEnum.YEAR_ONE,
    },
    {
      label: '200 Level',
      value: LevelsEnum.YEAR_TWO,
    },
    {
      label: '300 Level',
      value: LevelsEnum.YEAR_THREE,
    },
    {
      label: '400 Level',
      value: LevelsEnum.YEAR_FOUR,
    },
    {
      label: '500 Level',
      value: LevelsEnum.YEAR_FIVE,
    },
    {
      label: '600 Level',
      value: LevelsEnum.YEAR_SIX,
    },
    {
      label: 'Reference',
      value: LevelsEnum.REFERENCE,
    },
    {
      label: 'Unregistered',
      value: LevelsEnum.UNREGISTERED,
    },
  ]);
  sessionOptions = signal<string[]>(this.utilsService.generateSchoolSessions());

  /**
   * The number is a former student's, from their department's approved old
   * result sheets (2026-12-21). An alumnus has no level and no Course
   * Advisor, so the form shows "Alumni" there, and signs them up as one.
   */
  readonly alumnus = signal<{ fullName: string; claimed: boolean } | null>(null);
  readonly ALUMNI = 'ALUMNI';

  private readonly sub: Subscription = new Subscription();

  form: FormGroup = new FormGroup({
    fullname: new FormControl(null, Validators.required),
    email: new FormControl(null, [Validators.required, Validators.email]),
    registrationNumber: new FormControl(null, Validators.required),
    school: new FormControl(null, Validators.required),
    faculty: new FormControl(null, Validators.required),
    department: new FormControl(null, Validators.required),
    admissionYear: new FormControl(null, Validators.required),
    level: new FormControl(null, Validators.required),
    password: new FormControl(null, [Validators.required, Validators.pattern(STRONG_PASSWORD)]),
    confirm_password: new FormControl(null, Validators.required),
  });

  private readonly schoolId = toSignal(this.form.controls['school'].valueChanges, {
    initialValue: null,
  });

  /** The chosen university's registration-number rule, when Acheva has set one. */
  private readonly regNoRule = computed(() => {
    const school = this.schoolsOptions().find((s) => s._id === this.schoolId());
    const format = school?.registrationNumberFormat;
    return school && format ? { format, label: school.acronym?.trim() || school.name } : null;
  });

  readonly regNoPlaceholder = computed(() => {
    const rule = this.regNoRule();
    return rule ? `e.g. ${rule.format.example}` : 'Enter Reg. Number';
  });

  /**
   * Under the box, before anything is wrong — worded like the end of the
   * error: "FUTO registration numbers are 11 digits, e.g. 20171048835."
   */
  readonly regNoHint = computed(() => {
    const rule = this.regNoRule();
    if (!rule) return null;
    const length = describeRegistrationNumberLength(rule.format);
    return `${rule.label} registration numbers are ${length}, e.g. ${rule.format.example}.`;
  });

  /**
   * The last number the roll was asked about, and whether it was there. A
   * number ON the roll is never questioned, even when it does not fit the
   * rule — the roll is the authority, and older rolls kept other shapes.
   */
  private readonly checkedRegNo = signal<{ value: string; school: string; onRoll: boolean } | null>(
    null
  );

  /** Why a number that is not on the roll cannot be one of this school's. */
  readonly regNoProblem = computed(() => {
    const rule = this.regNoRule();
    const checked = this.checkedRegNo();
    if (!rule || !checked || checked.onRoll || checked.school !== this.schoolId()) return null;
    if (!checked.value.trim()) return null;
    return registrationNumberProblem(rule.format, checked.value, rule.label);
  });

  showPassword = signal<boolean>(false);
  showConfirmPassword = signal<boolean>(false);

  ngOnInit(): void {
    this.regNoListener();
    this.getSchools();
  }

  togglePasswordVisibility() {
    this.showPassword.update((val) => !val);
  }

  toggleConfirmPasswordVisibility() {
    this.showConfirmPassword.update((val) => !val);
  }

  getSchools() {
    this.store.dispatch(loadSchools());
    this.sub.add(
      this.store.select(schoolsSelector).subscribe({
        next: (schools) => {
          this.schoolsOptions.set(schools);
        },
      })
    );
  }

  getFaculties(event: MatSelectChange) {
    const schoolId = event.value as string;
    // A number typed before the school was chosen is looked up now.
    const regNo = this.form.controls['registrationNumber'].value;
    if (regNo) this.getStudentInfoByRegNo(regNo, schoolId);
    this.store.dispatch(loadFaculties({ schoolId }));
    this.sub.add(
      this.store.select(facultiesSelector).subscribe({
        next: (faculties) => {
          this.facultiesOptions.set(faculties);
        },
      })
    );
  }

  getDepartments(event: MatSelectChange | string) {
    const facultyId = typeof event === 'string' ? event : (event.value as string);
    this.store.dispatch(loadDepartments({ facultyId }));
    this.sub.add(
      this.store.select(departmentsSelector).subscribe({
        next: (departments) => {
          this.departmentsOptions.set(departments);
        },
      })
    );
  }

  regNoListener() {
    this.sub.add(
      this.form.controls['registrationNumber'].valueChanges
        .pipe(
          // What was said about the last number no longer applies.
          tap(() => this.checkedRegNo.set(null)),
          distinctUntilChanged(),
          debounceTime(800)
        )
        .subscribe({
          next: (regNo) => {
            const school = this.form.controls['school'].value;
            // No school yet: `getFaculties` looks it up once there is one.
            if (school) this.getStudentInfoByRegNo(regNo, school);
          },
        })
    );
  }

  getStudentInfoByRegNo(regNo: string, school: string) {
    this.loadingProfile.set(true);
    this.problem.set(null);
    this.authService
      .getStudentProfileByRegNo(regNo, school)
      .pipe(finalize(() => this.loadingProfile.set(false)))
      .subscribe({
        next: (resp) => {
          const studentInfo = resp.data;
          this.checkedRegNo.set({ value: String(regNo ?? ''), school, onRoll: !!studentInfo });
          const isAlumnus = studentInfo?.kind === 'ALUMNUS';
          this.alumnus.set(
            isAlumnus
              ? { fullName: studentInfo.fullName, claimed: studentInfo.claimed === true }
              : null
          );
          if (studentInfo) {
            const { fullName, admissionYear, level, faculty, department } = studentInfo;

            this.form.patchValue({
              fullname: fullName,
              admissionYear: admissionYear,
              // An alumnus has no level: the select shows "Alumni".
              level: isAlumnus ? this.ALUMNI : level,
              faculty: faculty?._id ?? '',
              department: department?._id ?? '',
            });

            this.form.controls['fullname'].disable();
            this.form.controls['admissionYear'].disable();
            this.form.controls['level'].disable();
            this.form.controls['faculty'].disable();
            this.form.controls['department'].disable();

            if (faculty) this.getDepartments(faculty._id);
          } else {
            this.form.patchValue({
              fullname: '',
              admissionYear: '',
              level: '',
              faculty: '',
              department: '',
            });

            this.form.controls['fullname'].enable();
            this.form.controls['admissionYear'].enable();
            this.form.controls['level'].enable();
            this.form.controls['faculty'].enable();
            this.form.controls['department'].enable();
          }
        },
        // Silent before: the details simply never filled in.
        error: () => {
          if (!regNo) return;
          this.problem.set(
            'Acheva could not look up your registration number. Check it and your connection, then type it again.'
          );
        },
      });
  }

  /**
   * The options carry plain ids. Reading `._id` off two strings compared
   * `undefined === undefined`, so every option matched and the first
   * department in the faculty showed: a Physics student read "Mathematics
   * Department" (found 2026-12-21).
   */
  compareFacultyFn(faculty1: IFaculty | string, faculty2: IFaculty | string) {
    return idOf(faculty1) === idOf(faculty2);
  }

  compareDepartmentFn(department1: IDepartment | string, department2: IDepartment | string) {
    return idOf(department1) === idOf(department2);
  }

  /** The first thing still to put right before the form can be sent, or null. */
  private unfinished(): string | null {
    return this.regNoProblem() ?? unfinishedSignUp(this.form.controls);
  }

  submitForm() {
    // A double-click lands both clicks before the button re-renders disabled.
    if (this.isLoading()) return;
    // The button takes a press on an unfinished form and says what is left:
    // switched off, it looked ready and did nothing (2026-12-29).
    // Like the details page, the boxes to correct are outlined too.
    this.problem.set(this.unfinished());
    if (this.problem()) {
      this.form.markAllAsTouched();
      return;
    }
    const {
      fullname,
      email,
      school,
      faculty,
      department,
      registrationNumber,
      password,
      confirm_password,
      session,
      level,
    } = this.form.getRawValue() as {
      fullname: string;
      email: string;
      school: string;
      faculty: string;
      department: string;
      registrationNumber: string;
      password: string;
      confirm_password: string;
      session: string;
      level: LevelsEnum;
    };

    if (password !== confirm_password) {
      this.toast.showNotification('warning', 'Password Mismatch', 'Passwords do not match', 5);

      return;
    }

    if (this.alumnus()) {
      this.submitAlumnus({ email, school, registrationNumber, password, confirm_password });
      return;
    }

    this.isLoading.set(true);
    const payload: ISignUp = {
      fullName: fullname,
      registrationNumber,
      email,
      password,
      confirmPassword: confirm_password,
      faculty,
      department,
      school,
      session,
      level,
    };

    this.sub.add(
      this.authService
        .signUp(payload)
        .pipe(finalize(() => this.isLoading.set(false)))
        .subscribe({
          next: (res) => {
            if (!res.status) {
              this.problem.set(signUpProblem(null));
              return;
            }
            // Sign up, then the ID photo, then the email code (2026-12-26).
            if (isSignUpSession(res.data)) {
              this.authService.adoptSignUpSession(res.data);
              this.toast.showNotification(
                'success',
                'Account Created',
                'Next, confirm your ID. Your email code comes after.'
              );
              void this.openPage(['/identity']);
              return;
            }
            this.toast.showNotification(
              'success',
              'Account Created',
              'Enter the code we sent to your email to finish.'
            );
            // `email` too: the confirm page's "Resend" needs it, and
            // without it the resend request was sent with no address.
            void this.openPage(['/auth/confirm-email'], {
              queryParams: { accountId: res.data._id, email },
            });
          },
          error: (err: HttpErrorResponse) => {
            this.problem.set(signUpProblem(err));
            // 400/403/404/429/500 already raise a toast in the error
            // interceptor; repeating it here replaced that one with raw
            // server text ("ThrottlerException: Too Many Requests").
            if (err.status !== HttpStatusCode.Conflict) return;
            this.toast.showNotification(
              'error',
              'Account Creation Failed',
              err?.error?.message || 'Something went wrong'
            );
          },
        })
    );
  }

  /** An alumnus gives only their email and password: the record holds the rest. */
  private submitAlumnus(form: {
    email: string;
    school: string;
    registrationNumber: string;
    password: string;
    confirm_password: string;
  }): void {
    this.isLoading.set(true);
    this.sub.add(
      this.authService
        .signUpAlumnus({
          registrationNumber: form.registrationNumber,
          school: form.school,
          email: form.email,
          password: form.password,
          confirmPassword: form.confirm_password,
        })
        .pipe(finalize(() => this.isLoading.set(false)))
        .subscribe({
          next: (res) => {
            if (!res.status) {
              this.problem.set(signUpProblem(null));
              return;
            }
            this.toast.showNotification(
              'success',
              'Account Created',
              'Enter the code we sent to your email to finish.'
            );
            void this.openPage(['/auth/confirm-email'], {
              queryParams: { accountId: (res.data as { _id: string })._id, email: form.email },
            });
          },
          error: (err: HttpErrorResponse) => {
            this.problem.set(signUpProblem(err));
            if (err.status !== HttpStatusCode.Conflict) return;
            this.toast.showNotification(
              'error',
              'Account Creation Failed',
              err?.error?.message || 'Something went wrong'
            );
          },
        })
    );
  }

  /**
   * Opens the next step. A tab opened before a release can ask for a page
   * file that is no longer there: the router then stayed on this form with
   * the account already made. Loading the address afresh gets the new files,
   * and the session is already stored.
   */
  private async openPage(commands: string[], extras?: NavigationExtras): Promise<void> {
    try {
      await this.router.navigate(commands, extras);
    } catch {
      this.loadPage(this.router.serializeUrl(this.router.createUrlTree(commands, extras)));
    }
  }

  /** A full page load; its own method so a test can stand in for it. */
  protected loadPage(url: string): void {
    window.location.assign(url);
  }

  ngOnDestroy(): void {
    this.sub.unsubscribe();
  }
}

/** An option's id, whether the select holds the id or the whole unit. */
function idOf(value: { _id: string } | string | null | undefined): string | null {
  if (value == null || value === '') return null;
  return typeof value === 'string' ? value : value._id;
}

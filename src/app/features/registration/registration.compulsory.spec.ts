import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { Registration } from './registration';
import {
  IMyRegistration,
  IRegistrationEntry,
  RANDOM_PICK_PREFIX,
  RegistrationService,
} from './registration.service';

/**
 * Registration is compulsory (the user, 2026-12-12). Once a student's school
 * fees clear the semester, Acheva registers their courses: compulsory ones,
 * their option's, electives at random. The page has no "register" form any
 * more. It says why nothing is registered yet (usually the fees, with the
 * way to pay), or shows what was registered and lets them change electives
 * while the window is open.
 */

const settings = {
  activeSession: '2027/2028',
  activeSemester: '1ST SEMESTER',
  registrationGraceDays: 60,
};

function entry(overrides: Partial<IRegistrationEntry> = {}): IRegistrationEntry {
  return {
    _id: 'e1',
    course: 'c1',
    courseCode: 'MTH301',
    courseTitle: 'Linear Algebra',
    units: 3,
    type: 'COMPULSORY',
    status: 'REGISTERED',
    source: 'AUTO',
    electiveGroup: null,
    note: null,
    ...overrides,
  };
}

function notRegistered(
  blockedBy: 'SCHOOL_FEES' | 'CURRICULUM' | 'STANDING' | null,
  reason: string
): IMyRegistration {
  return {
    registration: null,
    settings,
    grace: null,
    electiveOptions: [],
    excusedCourses: [],
    notRegistered: { reason, blockedBy },
  };
}

function registered(
  entries: IRegistrationEntry[],
  canEdit = true,
  source: 'AUTO' | 'CA' = 'AUTO'
): IMyRegistration {
  return {
    registration: {
      _id: 'r1',
      session: '2027/2028',
      semester: '1ST SEMESTER',
      level: '100',
      status: 'ACTIVE',
      totalUnits: 18,
      nonSiwesUnits: 18,
      entries,
      source,
      createdAt: '2027-09-14T10:00:00.000Z',
    },
    settings,
    grace: { editableUntil: '2027-11-13', daysLeft: 12, canEdit },
    electiveOptions: [
      {
        course: { _id: 'fr', courseCode: 'FRN101', courseTitle: 'French I' },
        units: 2,
        electiveGroup: 'A',
      },
      {
        course: { _id: 'ig', courseCode: 'IGB101', courseTitle: 'Igbo I' },
        units: 2,
        electiveGroup: 'A',
      },
    ],
    excusedCourses: [],
    notRegistered: null,
  };
}

const frenchPicked = entry({
  _id: 'e2',
  course: 'fr',
  courseCode: 'FRN101',
  courseTitle: 'French I',
  units: 2,
  type: 'ELECTIVE',
  electiveGroup: 'A',
  note: `${RANDOM_PICK_PREFIX} — change it while the registration window is open`,
});

describe('Registration — compulsory registration', () => {
  let fixture: ComponentFixture<Registration>;

  async function setup(data: IMyRegistration) {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [Registration],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: RegistrationService,
          useValue: {
            me: () => of({ data }),
            editElectives: () => of({ data }),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(Registration);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';

  it('says the fees hold it back and links to paying and to the receipt upload', async () => {
    await setup(
      notRegistered(
        'SCHOOL_FEES',
        'Pay at least one instalment of your school fees. Your courses are registered for you the moment you pay.'
      )
    );

    expect(el().querySelector('[data-testid="not-registered"]')).not.toBeNull();
    expect(text()).toContain('registered for you the moment you pay');
    const links = Array.from(el().querySelectorAll('a')).map((a) => a.getAttribute('href'));
    expect(links).toContain('/school-fees');
    expect(links).toContain('/school-fees/receipt');
  });

  it('gives the reason without a pay link when it is not the fees', async () => {
    await setup(
      notRegistered('CURRICULUM', 'Your department has no courses set for this semester.')
    );

    expect(text()).toContain('no courses set for this semester');
    expect(el().querySelector('a[href="/school-fees"]')).toBeNull();
  });

  it('has no register form any more', async () => {
    await setup(notRegistered('SCHOOL_FEES', 'Pay your school fees.'));
    expect(text()).not.toContain('Register my courses');
    expect(el().querySelector('input[type="checkbox"]')).toBeNull();
  });

  it('says Acheva registered the courses after the fees were paid', async () => {
    await setup(registered([entry()]));
    expect(text()).toContain('Registered for you on');
    expect(text()).toContain('after your school fees were paid');
    expect(text()).toContain('MTH301');
  });

  it('does not claim Acheva registered what the Course Advisor did', async () => {
    await setup(registered([entry({ source: 'CA' })], true, 'CA'));
    expect(text()).not.toContain('Registered for you on');
  });

  it('says how many electives were picked at random while the window is open', async () => {
    await setup(registered([entry(), frenchPicked]));
    expect(text()).toContain('1 elective was picked for you at random');
    expect(text()).toContain('Your elective choices');
  });

  it('says the rest comes with the fees when only the advisor-approved course is registered', async () => {
    const data = {
      ...registered([entry({ source: 'CA' })], true, 'CA'),
      notRegistered: {
        reason: 'Pay your school fees. Your courses are registered for you the moment you pay.',
        blockedBy: 'SCHOOL_FEES' as const,
      },
    };
    await setup(data);
    expect(el().querySelector('[data-testid="partly-registered"]')).not.toBeNull();
    expect(text()).toContain('Only what your Course Advisor approved is registered so far');
    expect(el().querySelector('a[href="/school-fees"]')).not.toBeNull();
  });

  it('closes the elective choices once the window shuts', async () => {
    await setup(registered([entry(), frenchPicked], false));
    expect(text()).toContain('The registration window is closed');
    expect(text()).not.toContain('Your elective choices');
  });
});

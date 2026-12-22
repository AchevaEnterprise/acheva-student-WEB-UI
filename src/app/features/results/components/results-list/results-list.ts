import { OverlayModule } from '@angular/cdk/overlay';
import { NgClass } from '@angular/common';
import { Component, computed, inject, OnInit, output, signal } from '@angular/core';
import { finalize } from 'rxjs';
import { LevelsEnum } from '../../../../core/models/school.model';
import { levelLabel } from '../../../../core/utility/standing-label';
import { IResultEntry } from '../../../../core/models/student.model';
import { StudentService } from '../../../../core/services/student';
import { Button } from '../../../../shared/form/button/button';
import { Skeleton } from '../../../../shared/skeleton/skeleton';
import { Svg } from '../../../../shared/svg/svg';
import { AuthenticationService } from '../../../auth/services/auth.service';
import { FeaturesService } from '../../../../core/features/features.service';
import { TranscriptDownload } from '../../../transcript/components/transcript-download/transcript-download';

export interface IResultSessions {
  level: LevelsEnum;
  session: string;
  active: boolean;
  payed: boolean;
  entries: IResultEntry[];
}

@Component({
  selector: 'app-results-list',
  imports: [Svg, NgClass, Skeleton, Button, OverlayModule, TranscriptDownload],
  templateUrl: './results-list.html',
  styleUrl: './results-list.scss',
})
export class ResultsList implements OnInit {
  /** "300 Level", or "Extra Year" for a year sat as EXCEPTION. */
  readonly levelLabel = levelLabel;

  private readonly authService = inject(AuthenticationService);
  private readonly studentService = inject(StudentService);
  private readonly features = inject(FeaturesService);

  /** The academic record download, where the university offers it (white-label §7). */
  readonly transcriptsOn = computed(() => this.features.allows('transcripts'));
  viewSessionResultEvent = output<IResultSessions>();

  loading = signal(false);
  isOpen = signal(false);

  sessionsList = signal<IResultSessions[]>([
    {
      level: LevelsEnum.YEAR_ONE,
      session: this.authService.activeAccount()!.session!,
      active: false,
      payed: true,
      entries: [],
    },
    {
      level: LevelsEnum.YEAR_TWO,
      session: this.authService.activeAccount()!.session!,
      active: false,
      payed: true,
      entries: [],
    },
    {
      level: LevelsEnum.YEAR_THREE,
      session: this.authService.activeAccount()!.session!,
      active: false,
      payed: true,
      entries: [],
    },
    {
      level: LevelsEnum.YEAR_FOUR,
      session: this.authService.activeAccount()!.session!,
      active: false,
      payed: true,
      entries: [],
    },
    {
      level: LevelsEnum.YEAR_FIVE,
      session: this.authService.activeAccount()!.session!,
      active: false,
      payed: true,
      entries: [],
    },
    {
      level: LevelsEnum.YEAR_SIX,
      session: this.authService.activeAccount()!.session!,
      active: false,
      payed: true,
      entries: [],
    },
    {
      level: LevelsEnum.REFERENCE,
      session: this.authService.activeAccount()!.session!,
      active: false,
      payed: true,
      entries: [],
    },
    {
      level: LevelsEnum.UNREGISTERED,
      session: this.authService.activeAccount()!.session!,
      active: false,
      payed: true,
      entries: [],
    },
  ]);

  viewSessionResult(session: IResultSessions) {
    if (!session.payed) {
      this.isOpen.set(true);
      return;
    }

    if (!session.active) return;

    this.viewSessionResultEvent.emit(session);
  }

  ngOnInit(): void {
    this.getResultBySessions();
  }

  getResultBySessions() {
    this.loading.set(true);
    this.studentService
      .getResultsBySessions()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (resp) => {
          this.sessionsList.update((sessionsList: IResultSessions[]) => {
            for (const session of sessionsList) {
              for (const sesionResp of resp.data) {
                if (sesionResp.level === session.level) {
                  session.session = sesionResp.session;
                  session.entries = sesionResp.entries;
                  session.active = true;
                }
              }
            }
            return sessionsList;
          });
        },
      });
  }

  cancelOverlay() {
    this.isOpen.set(false);
  }
}

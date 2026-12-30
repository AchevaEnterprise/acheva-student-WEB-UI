import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';

import { AcademicTermService } from '../../core/services/academic-term';
import { Skeleton } from '../skeleton/skeleton';
import { BrandService } from '../../core/brand/brand.service';
import { keepFresh } from '../../core/live-data';

/**
 * "2026/2027 session · First semester" — on every dashboard, so nobody has
 * to ask what term it is. Sits beside the greeting; wraps under it on a
 * phone.
 */
@Component({
  selector: 'app-academic-term',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Skeleton],
  templateUrl: './academic-term.html',
  styleUrl: './academic-term.scss',
})
export class AcademicTerm implements OnInit {
  protected readonly brand = inject(BrandService);
  private readonly academicTerm = inject(AcademicTermService);
  readonly term = this.academicTerm.term;

  constructor() {
    keepFresh(() => this.academicTerm.load());
  }

  ngOnInit(): void {
    this.academicTerm.load();
  }
}

import { Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { filter, Observable } from 'rxjs';
import { Button } from '../form/button/button';

/**
 * What the sheet asks. `title`, `confirmLabel` and `destructive` are
 * optional so older callers that pass only `message` and `subTitle` keep
 * working.
 */
export interface IConfirmationData {
  message: string;
  subTitle?: string;
  title?: string;
  confirmLabel?: string;
  destructive?: boolean;
}

@Component({
  selector: 'app-confirmation',
  imports: [MatDialogModule, Button],
  templateUrl: './confirmation.html',
  styleUrl: './confirmation.scss',
})
export class Confirmation {
  private readonly dialogRef = inject(MatDialogRef<Confirmation>);
  public readonly data = inject<IConfirmationData>(MAT_DIALOG_DATA);

  cancel() {
    this.dialogRef.close(false);
  }

  confrim() {
    this.dialogRef.close(true);
  }
}

/** Opens the confirmation sheet and emits once, only if the student confirms. */
export function confirmFirst(dialog: MatDialog, data: IConfirmationData): Observable<true> {
  return dialog
    .open<Confirmation, IConfirmationData, boolean>(Confirmation, { data, autoFocus: false })
    .afterClosed()
    .pipe(filter((yes): yes is true => yes === true));
}

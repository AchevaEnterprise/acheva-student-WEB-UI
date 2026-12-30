import { createAction, props } from '@ngrx/store';
import { INotification } from '../../models/notification.model';

/** The student left the portal: what was read goes, and so does an answer still on its way. */
export const clearNotification = createAction('[Notification] Clear');
export const loadNotification = createAction('[Notification] Get system notifications');
export const saveNotification = createAction(
  '[Notification] Save system notifications successfully',
  props<{ notifications: INotification[] }>()
);
export const saveNotificationError = createAction(
  '[Notification] Save system notifications failed',
  props<{ error: string }>()
);

import { createAction, props } from '@ngrx/store';
import { IStudentProfile } from '../../models/student.model';

// PROFILE
/** The student left the portal: what was read goes, and so does an answer still on its way. */
export const clearProfile = createAction('[Profile] Clear');
export const loadProfile = createAction('[Profile] Get user profile');
export const saveProfile = createAction(
  '[Profile] Save user profile successfully',
  props<{ profile: IStudentProfile }>()
);
export const saveProfileError = createAction(
  '[Profile] Save user profile failed',
  props<{ error: string }>()
);

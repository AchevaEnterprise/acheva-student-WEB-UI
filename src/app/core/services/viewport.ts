import { Injectable, signal } from '@angular/core';

/** Below this width the portal is a phone app: bottom tabs, no sidebar. */
export const MOBILE_QUERY = '(max-width: 767px)';

/**
 * Whether the screen is a phone (2026-11-30). One place answers it, so the
 * layout, the dialogs and the pages switch at the same width.
 */
@Injectable({ providedIn: 'root' })
export class ViewportService {
  private readonly query = window.matchMedia(MOBILE_QUERY);
  readonly isMobile = signal(this.query.matches);

  /**
   * A page that needs the whole screen on a phone — an open conversation,
   * with its own header and its composer at the foot — hides the top bar
   * and the tab bar while it does.
   */
  readonly hideTabs = signal(false);

  constructor() {
    this.query.addEventListener('change', (event) => this.isMobile.set(event.matches));
  }
}

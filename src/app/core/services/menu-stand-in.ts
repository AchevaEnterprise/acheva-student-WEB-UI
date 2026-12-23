import { Injectable, signal } from '@angular/core';

interface IMenuStandIn {
  /** The address of the page that stands in, without its query. */
  readonly path: string;
  /** The menu route it lights (`service-charge`); null lights nothing, while it is not known. */
  readonly route: string | null;
}

/**
 * A page that belongs to another menu item while it is open.
 *
 * Every online payment ends on /dues/complete, which on its own would light
 * Departmental Dues for a school fee or a service charge. The success page
 * names the page its payment was for instead, and the side bar lights that.
 */
@Injectable({ providedIn: 'root' })
export class MenuStandIn {
  private readonly current = signal<IMenuStandIn | null>(null);

  /** The menu route to light at `path`: a stand-in's (null while not known), else undefined. */
  routeFor(path: string): string | null | undefined {
    const standIn = this.current();
    return standIn?.path === path ? standIn.route : undefined;
  }

  set(path: string, route: string | null): void {
    this.current.set({ path, route: route?.replace(/^\//, '') ?? null });
  }

  clear(path: string): void {
    if (this.current()?.path === path) this.current.set(null);
  }
}

import { NgClass } from '@angular/common';
import { Component, Input, signal } from '@angular/core';
import { brandNow } from '../../core/brand/brand-now';
import { brandedSvgSrc } from '../../core/brand/svg-brand-colours';

@Component({
  selector: 'app-svg',
  imports: [NgClass],
  template: `<img
    [src]="shown()"
    class="block"
    [ngClass]="svgClass"
    [style.width]="svgWidth"
    [style.height]="svgHeight"
    [style.visibility]="pending() ? 'hidden' : null"
    alt="Svg"
  /> `,
})
export class Svg {
  @Input() svgClass?: string;
  @Input() svgWidth = '100%';
  @Input() svgHeight = '100%';

  /**
   * What the image shows: the file, or on a partner's address the file in
   * the partner's colours (white-label §3). Until that is ready the file
   * holds the space, hidden, so Acheva's blues never show first.
   */
  protected readonly shown = signal('');
  protected readonly pending = signal(false);
  private file = '';

  @Input() set src(value: string) {
    this.file = value;
    this.shown.set(value);
    if (brandNow().default || !value) {
      this.pending.set(false);
      return;
    }
    this.pending.set(true);
    void brandedSvgSrc(value).then((url) => {
      if (this.file !== value) return;
      this.shown.set(url);
      this.pending.set(false);
    });
  }

  get src(): string {
    return this.file;
  }
}

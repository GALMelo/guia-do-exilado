import { Injectable, signal } from '@angular/core';

/** Opens and closes the Help center (hotkeys, support and version). */
@Injectable({ providedIn: 'root' })
export class HelpService {
  readonly open = signal(false);

  toggle(): void {
    this.open.update((v) => !v);
  }

  close(): void {
    this.open.set(false);
  }
}

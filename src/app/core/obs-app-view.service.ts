import { Injectable } from '@angular/core';
import { bridge } from './bridge';

/**
 * Shows the open app in OBS without images: while OBS is connected and the app is open over the game,
 * records the page itself (DOM + styles + changes, via rrweb) and sends the events; the OBS page replays them live.
 * Only turns on on demand (the main process says so) and masks text fields.
 */
@Injectable({ providedIn: 'root' })
export class ObsAppViewService {
  private stop: (() => void) | undefined;
  /** Current OBS intent (on/off): it counts even if it arrives while rrweb is loading. */
  private wanted = false;
  private rr: typeof import('rrweb') | null = null;

  start(): void {
    bridge.obs.onAppView((on) => {
      this.wanted = on;
      void (on ? this.begin() : this.end());
    });
    bridge.obs.onAppSnapshot(() => this.rr?.record.takeFullSnapshot(true));
  }

  private async begin(): Promise<void> {
    if (this.stop) return;
    this.rr ??= await import('rrweb');
    if (this.stop || !this.wanted) return;
    this.stop = this.rr.record({
      emit: (event) => bridge.obs.appEvent({ base: document.baseURI, event }),
      // The main app has sensitive fields (Settings); the price check only has search filters.
      maskAllInputs: !/^#\/price/.test(location.hash),
      recordCanvas: false,
      collectFonts: false,
      sampling: { mousemove: false, mouseInteraction: false, scroll: 80, input: 'last' },
    });
  }

  private end(): void {
    this.stop?.();
    this.stop = undefined;
  }
}

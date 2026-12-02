import { Injectable, signal } from '@angular/core';
import { bridge, UpdateStatus } from './bridge';

/** Updater state (the heavy work stays in the main process: electron/updater.cjs). */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  readonly status = signal<UpdateStatus | null>(null);
  private started = false;

  start(): void {
    if (this.started) return;
    this.started = true;
    bridge.update.onStatus((s) => this.status.set(s));
    void bridge.update.get().then((s) => s && this.status.set(s));
  }

  async check(): Promise<void> {
    this.status.set(await bridge.update.check());
  }

  install(): void {
    void bridge.update.install();
  }
}

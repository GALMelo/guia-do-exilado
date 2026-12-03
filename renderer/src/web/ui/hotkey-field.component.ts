import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { TPipe } from '../i18n/i18n';
import type { AppConfig } from '../background/models';

export type HotkeyName = keyof AppConfig['hotkeys'];

/** Hotkey field: click and press the key; Esc, Backspace or Delete clear it. Saves into hotkeys.<name>. */
@Component({
  selector: 'app-hotkey-field',
  imports: [TPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<input class="hk" readonly [value]="value() || ('settings.hk.none' | t)" (keydown)="capture($event)" [title]="'settings.hk.hint' | t" />`,
  styles: `
    :host {
      display: inline-block;
    }
    .hk {
      width: 150px;
      text-align: center;
      cursor: pointer;
      padding: 7px 12px;
      border-radius: 999px;
      border: 1px solid var(--line-2);
      background: #14110e;
      color: var(--text);
      font-size: var(--fs-md);
    }
    .hk:focus {
      outline: none;
      border-color: var(--copper-2);
    }
  `,
})
export class HotkeyFieldComponent {
  private cfg = inject(ConfigService);
  readonly name = input.required<HotkeyName>();
  protected readonly value = computed(() => this.cfg.config().hotkeys[this.name()]);

  /** Converts the pressed key into an Electron "accelerator". */
  protected capture(ev: KeyboardEvent): void {
    ev.preventDefault();
    const name = this.name();
    if (ev.key === 'Escape' || ev.key === 'Backspace' || ev.key === 'Delete') {
      this.cfg.patch('hotkeys', { [name]: '' } as never);
      return;
    }
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(ev.key)) return;
    if (ev.key === 'CapsLock') {
      this.cfg.patch('hotkeys', { [name]: 'Capslock' } as never);
      return;
    }
    let key = ev.key.length === 1 ? ev.key.toUpperCase() : ev.key;
    if (/^Arrow/.test(key)) key = key.replace('Arrow', '');
    if (key === ' ') key = 'Space';
    const mods = [ev.ctrlKey && 'Ctrl', ev.altKey && 'Alt', ev.shiftKey && 'Shift'].filter(Boolean);
    const isF = /^F\d{1,2}$/.test(key);
    if (!mods.length && !isF && !/^(PageUp|PageDown|Home|End|Insert)$/.test(key)) return; // requires a modifier for common keys
    this.cfg.patch('hotkeys', { [name]: [...mods, key].join('+') } as never);
  }
}

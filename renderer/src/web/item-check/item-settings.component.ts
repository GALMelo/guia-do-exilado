import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { TPipe } from '../i18n/i18n';
import { HotkeyFieldComponent } from '../ui/hotkey-field.component';
import { SETTINGS_PANEL_STYLES } from '../ui/settings-panel.styles';

/** Item shortcuts (Settings): the popup shown when an item is copied, and the omnikey. */
@Component({
  selector: 'app-item-settings',
  imports: [TPipe, HotkeyFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: SETTINGS_PANEL_STYLES,
  template: `
    <div>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.itemInfoEnabled' | t }}</span>
          <span class="d">{{ 'fs.itemInfo.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().itemInfo.enabled" (change)="bool('enabled', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.omnikeyEnabled' | t }}</span>
          <span class="d">{{ 'fs.omnikey.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="c().itemInfo.omnikey" (change)="bool('omnikey', $event)" /></div>
      </label>
      <div class="set-row" [class.off]="!c().itemInfo.omnikey">
        <div class="set-label">
          <span class="t">{{ 'settings.hk.omnikey' | t }}</span>
        </div>
        <div class="set-ctrl"><app-hotkey-field name="omnikey" /></div>
      </div>
      <p class="set-note">{{ 'fs.omnikey.note' | t }}</p>
    </div>
  `,
})
export class ItemSettingsComponent {
  private cfg = inject(ConfigService);

  protected c() {
    return this.cfg.config();
  }

  protected bool(key: 'enabled' | 'omnikey', ev: Event): void {
    this.cfg.patch('itemInfo', { [key]: (ev.target as HTMLInputElement).checked });
  }
}

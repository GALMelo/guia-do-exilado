import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { TPipe } from '../i18n/i18n';
import type { AppConfig } from '../background/models';
import { HotkeyFieldComponent } from '../ui/hotkey-field.component';
import { SETTINGS_PANEL_STYLES } from '../ui/settings-panel.styles';

/** Regex tab settings: quick menu key and behavior when a search is chosen. */
@Component({
  selector: 'app-regex-settings',
  imports: [TPipe, HotkeyFieldComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: SETTINGS_PANEL_STYLES,
  template: `
    <div class="panel">
      <h3 class="set-group">{{ 'settings.quick' | t }}</h3>
      <p class="set-note">{{ 'fs.quick.d' | t }}</p>
      <div class="set-row">
        <div class="set-label">
          <span class="t">{{ 'fs.quickKey' | t }}</span>
        </div>
        <div class="set-ctrl"><app-hotkey-field name="regexMenu" /></div>
      </div>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.quickFavs' | t }}</span>
          <span class="d">{{ 'fs.quickFavs.d' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="q().onlyFavorites" (change)="bool('onlyFavorites', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.quickClose' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="q().closeAfter" (change)="bool('closeAfter', $event)" /></div>
      </label>
      <label class="set-row">
        <div class="set-label">
          <span class="t">{{ 'settings.quickRemember' | t }}</span>
        </div>
        <div class="set-ctrl"><input type="checkbox" class="toggle" [checked]="q().remember" (change)="bool('remember', $event)" /></div>
      </label>
    </div>
  `,
})
export class RegexSettingsComponent {
  private cfg = inject(ConfigService);

  protected q() {
    return this.cfg.config().regex.quick;
  }

  protected bool(key: 'onlyFavorites' | 'closeAfter' | 'remember', ev: Event): void {
    const quick: AppConfig['regex']['quick'] = { ...this.q(), [key]: (ev.target as HTMLInputElement).checked };
    this.cfg.patch('regex', { quick });
  }
}

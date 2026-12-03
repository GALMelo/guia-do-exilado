// Settings screen: the sections menu and the open section. Each section is its own part (settings-*.component);
// what they share lives in settings.state.ts and the common look in settings-sections.scss.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { ItemSettingsComponent } from '../item-check/item-settings.component';
import { SECTIONS, SettingsState } from './settings.state';
import { SettingsAppearanceComponent } from './settings-appearance.component';
import { SettingsGameComponent } from './settings-game.component';
import { SettingsHotkeysComponent } from './settings-hotkeys.component';
import { SettingsOverlaysComponent } from './settings-overlays.component';
import { SettingsPriceComponent } from './settings-price.component';
import { SettingsObsComponent } from './settings-obs.component';
import { SettingsBehaviorComponent } from './settings-behavior.component';
import { SettingsVersionComponent } from './settings-version.component';
import { SettingsAboutComponent } from './settings-about.component';

@Component({
  selector: 'app-settings',
  imports: [
    TPipe,
    IconComponent,
    ItemSettingsComponent,
    SettingsAppearanceComponent,
    SettingsGameComponent,
    SettingsHotkeysComponent,
    SettingsOverlaysComponent,
    SettingsPriceComponent,
    SettingsObsComponent,
    SettingsBehaviorComponent,
    SettingsVersionComponent,
    SettingsAboutComponent,
  ],
  providers: [SettingsState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
})
export class SettingsComponent {
  protected readonly state = inject(SettingsState);
  protected readonly sections = SECTIONS;
  private router = inject(Router);

  constructor() {
    // The red (!) button at the top opens the hotkeys directly, even with Settings already open.
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => {
      if (/[?&]s=hotkeys/.test(location.hash)) this.state.section.set('hotkeys');
    });
  }
}

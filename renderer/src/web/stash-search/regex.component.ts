// Regex screen: category cards and tabs; the parts do the rest. Shared state lives in regex.state.ts.
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { TPipe } from '../i18n/i18n';
import { MapsComponent } from '../map-check/maps.component';
import { RegexSettingsComponent } from './regex-settings.component';
import { IconComponent } from '../ui/icon.component';
import { ModRegexComponent } from './mod-regex.component';
import { ModRegexStore, RegexCategory } from './mod-regex.store';
import { RegexLibraryComponent } from './regex-library.component';
import { RegexSavedComponent } from './regex-saved.component';
import { RegexVendorEquipComponent } from './regex-vendor-equip.component';
import { RegexVendorModsComponent } from './regex-vendor-mods.component';
import { RegexVendorSummaryComponent } from './regex-vendor-summary.component';
import { RegexState } from './regex.state';

const CATEGORIES: { id: RegexCategory; icon: string }[] = [
  { id: 'vendor', icon: 'swords' },
  { id: 'maps', icon: 'map' },
  { id: 'tablet', icon: 'layers' },
  { id: 'relic', icon: 'gem' },
  { id: 'base', icon: 'shield' },
];

/**
 * Regex module: generates searches and only copies them to the clipboard.
 * The player pastes in game (Ctrl+F, Ctrl+V) — no key is sent to the game.
 */
@Component({
  selector: 'app-regex',
  imports: [TPipe, IconComponent, RegexSettingsComponent, MapsComponent, ModRegexComponent, RegexVendorEquipComponent, RegexVendorModsComponent, RegexVendorSummaryComponent, RegexLibraryComponent, RegexSavedComponent],
  providers: [RegexState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './regex.component.html',
  styleUrls: ['./regex-common.scss', './regex.component.scss'],
})
export class RegexComponent {
  /** What the searches are for (remembered while the app is open). */
  protected readonly category = inject(ModRegexStore).category;
  protected readonly state = inject(RegexState);

  protected readonly categoryList = CATEGORIES;

  constructor() {
    // Accepts #/regex?type=maps|tablet|relic|base (links, the old Maps address and tests).
    inject(ActivatedRoute)
      .queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((q) => {
        const type = CATEGORIES.find((c) => c.id === q.get('type'));
        // A link to a tab without a type (the Campaign favorites) means the vendor page.
        if (type) this.category.set(type.id);
        else if (q.has('tab')) this.category.set('vendor');
      });
    // With no favorites in the library, opens on "All"; with favorites, starts on them (as in F6).
    if (this.state.libAll().some((e) => e.fav)) this.state.libSection.set('favs');
  }
}

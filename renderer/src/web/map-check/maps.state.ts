// Shared state of the map screen: criteria, profiles and the quick search.
import { Injectable, computed, inject, signal } from '@angular/core';
import { ConfigService } from '../background/config.service';
import { DataService } from '../background/data.service';
import { I18n } from '../i18n/i18n';
import { SelectOption } from '../ui/select.component';
import { MapInfoService, rankOfSkulls, skullsOf } from './map-info.service';
import { MapModType } from './map-mods-pt';

export type View = 'criteria' | 'search' | 'atlas' | 'profiles' | 'settings';

export interface SearchOpts {
  avoid: boolean;
  avoidSkulls: number;
  find: boolean;
  minStars: number;
  all: boolean;
}

export const SEARCH_KEY = 'gde.mapsearch.v2';

export const DEFAULT_OPTS: SearchOpts = { avoid: true, avoidSkulls: 3, find: true, minStars: 1, all: false };

@Injectable()
export class MapsState {
  private data = inject(DataService);
  private maps = inject(MapInfoService);
  private cfg = inject(ConfigService);
  private i18n = inject(I18n);

  readonly view = signal<View>((/[?&]tab=(search|atlas|profiles|settings)/.exec(location.hash)?.[1] as View) ?? 'criteria');
  readonly levels = [1, 2, 3];
  readonly toast = signal('');

  /** Form open in Settings: new/import, build or farm. */
  readonly form = signal<{ kind: 'build' | 'farm'; action: 'new' | 'import'; text: string; preset: string } | null>(null);

  readonly buildOptions = computed<SelectOption[]>(() => this.maps.profileNames().map((n) => ({ value: n, label: this.profileLabel(n) })));
  readonly farmOptions = computed<SelectOption[]>(() => this.maps.farmNames().map((n) => ({ value: n, label: n })));

  readonly all = computed(() => {
    this.cfg.config(); // recomputes when skulls and stars change
    return this.data
      .mapMods()
      .filter((m) => this.showLegacy() || !m.legacy)
      .map((m) => ({
        ...m,
        label: this.maps.label(m.id),
        example: m.patterns[0]?.join(' / ') ?? '',
        skulls: skullsOf(this.maps.rank(m.id)),
        interest: this.maps.interest(m.id),
      }));
  });

  /** "Add" selector: which list is receiving and the search text. */
  readonly adding = signal<'danger' | 'want' | null>(null);

  readonly pickQuery = signal('');

  readonly pickList = computed(() => {
    const kind = this.adding();
    if (!kind) return [];
    const q = this.pickQuery().trim().toLowerCase();
    return this.all()
      .filter((m) => (kind === 'danger' ? !m.prop && m.skulls === 0 : m.interest === 0))
      .filter((m) => !q || m.label.toLowerCase().includes(q) || m.example.toLowerCase().includes(q))
      .sort((a, b) => a.label.localeCompare(b.label, this.i18n.locale()))
      .slice(0, 80);
  });

  readonly catalogOpen = signal(false);
  readonly filter = signal('');
  readonly tab = signal<MapModType | 'all'>('all');
  readonly showLegacy = signal(false);

  typeLabel(t: string): string {
    return this.i18n.t('map.type.' + t);
  }

  /** Clicking a skull sets the danger; clicking the already selected one clears it. */
  setSkulls(id: string, current: number, n: number): void {
    this.maps.setRank(id, rankOfSkulls(current === n ? 0 : n));
  }

  setStars(id: string, current: number, n: number): void {
    this.maps.setInterest(id, current === n ? 0 : n);
  }

  openPicker(kind: 'danger' | 'want'): void {
    this.pickQuery.set('');
    this.adding.set(this.adding() === kind ? null : kind);
  }

  addMod(id: string): void {
    if (this.adding() === 'danger') this.maps.setRank(id, rankOfSkulls(1));
    else this.maps.setInterest(id, 1);
    this.pickQuery.set('');
  }

  /** Property minimum (e.g. rarity >= 50%). Giving a minimum already sets the first star. */
  setMin(id: string, key: string, ev: Event): void {
    const v = Number((ev.target as HTMLInputElement).value) || 0;
    this.maps.setMin(key, v);
    if (v > 0 && !this.maps.interest(id)) this.maps.setInterest(id, 1);
  }

  readonly sOpt = signal<SearchOpts>(this.loadOpts());

  readonly search = computed(() => {
    this.cfg.config();
    return this.maps.searchBy(this.sOpt());
  });

  readonly regexOpen = signal(false);

  private loadOpts(): SearchOpts {
    try {
      return { ...DEFAULT_OPTS, ...(JSON.parse(localStorage.getItem(SEARCH_KEY) ?? '{}') as Partial<SearchOpts>) };
    } catch {
      return DEFAULT_OPTS;
    }
  }

  /** "Manage" mode of the Profiles tab (rename and delete) and the profile being renamed. */
  readonly manage = signal<'build' | 'farm' | null>(null);

  readonly renaming = signal<{ kind: 'build' | 'farm'; from: string } | null>(null);

  /** The default profile is called 'Padrão' internally (it is the key); on screen it shows in the interface language. */
  profileLabel(n: string): string {
    return n === 'Padrão' ? this.i18n.t('map.profile.default') : n;
  }

  flash(msg: string): void {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(''), 3000);
  }
}

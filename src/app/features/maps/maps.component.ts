import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { bridge } from '../../core/bridge';
import { ConfigService } from '../../core/config.service';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n/i18n';
import { FARM_PRESETS, MapInfoService, rankOfSkulls, skullsOf } from './map-info.service';
import { MAP_MOD_TYPES, MapModType } from './map-mods-pt';
import { SEARCH_LIMIT } from './map-regex';
import { IconComponent } from '../../shared/icon.component';
import { SelectComponent, SelectOption } from '../../shared/select.component';
import { AtlasComponent } from './atlas.component';

type View = 'criteria' | 'search' | 'atlas' | 'profiles' | 'settings';

interface SearchOpts {
  avoid: boolean;
  avoidSkulls: number;
  find: boolean;
  minStars: number;
  all: boolean;
}
const SEARCH_KEY = 'gde.mapsearch.v2';
const DEFAULT_OPTS: SearchOpts = { avoid: true, avoidSkulls: 3, find: true, minStars: 1, all: false };
const PRESET_ICON: Record<string, string> = { currency: 'coins', sustain: 'bag', rares: 'skull', custom: 'sliders' };

/**
 * Maps, around three player questions:
 *  - Can I run this map with my build?         → My criteria (skulls) and the waystone overlay;
 *  - Is it worth it for my farm?               → My criteria (stars) and the farm strategies;
 *  - How do I find several good maps in stash? → Quick search (two independent criteria).
 */
@Component({
  selector: 'app-maps',
  imports: [TPipe, IconComponent, AtlasComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:pointerdown)': 'closePicker($event)', '(document:keydown.escape)': 'adding.set(null)' },
  templateUrl: './maps.component.html',
  styleUrl: './maps.component.scss',
})
export class MapsComponent {
  private data = inject(DataService);
  protected maps = inject(MapInfoService);
  protected cfg = inject(ConfigService);
  private i18n = inject(I18n);

  protected readonly view = signal<View>((/[?&]tab=(search|atlas|profiles|settings)/.exec(location.hash)?.[1] as View) ?? 'criteria');
  protected readonly views: { id: View; icon: string }[] = [
    { id: 'criteria', icon: 'sliders' },
    { id: 'search', icon: 'search' },
    { id: 'profiles', icon: 'shield' },
    { id: 'atlas', icon: 'compass' },
    { id: 'settings', icon: 'gear' },
  ];
  protected readonly levels = [1, 2, 3];
  protected readonly types = MAP_MOD_TYPES;
  protected readonly limit = SEARCH_LIMIT;
  protected readonly presets = FARM_PRESETS;
  protected readonly presetIcon = PRESET_ICON;

  protected readonly toast = signal('');
  /** Form open in Settings: new/import, build or farm. */
  protected readonly form = signal<{ kind: 'build' | 'farm'; action: 'new' | 'import'; text: string; preset: string } | null>(null);

  /* ---------------- active profiles ---------------- */

  protected readonly buildOptions = computed<SelectOption[]>(() => this.maps.profileNames().map((n) => ({ value: n, label: this.profileLabel(n) })));
  protected readonly farmOptions = computed<SelectOption[]>(() => this.maps.farmNames().map((n) => ({ value: n, label: n })));
  protected readonly presetOptions = computed<SelectOption[]>(() => [
    ...FARM_PRESETS.map((p) => ({ value: p.id, label: this.i18n.t('map.preset.' + p.id) })),
    { value: 'copy', label: this.i18n.t('map.preset.copy') },
  ]);

  /* ---------------- My criteria ---------------- */

  private readonly all = computed(() => {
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

  protected readonly dangerList = computed(() =>
    this.all()
      .filter((m) => !m.prop && m.skulls > 0)
      .sort((a, b) => b.skulls - a.skulls || a.label.localeCompare(b.label, this.i18n.locale())),
  );
  protected readonly wantList = computed(() =>
    this.all()
      .filter((m) => m.interest > 0)
      .sort((a, b) => b.interest - a.interest || a.label.localeCompare(b.label, this.i18n.locale())),
  );

  /** "Add" selector: which list is receiving and the search text. */
  protected readonly adding = signal<'danger' | 'want' | null>(null);
  protected readonly pickQuery = signal('');
  protected readonly pickList = computed(() => {
    const kind = this.adding();
    if (!kind) return [];
    const q = this.pickQuery().trim().toLowerCase();
    return this.all()
      .filter((m) => (kind === 'danger' ? !m.prop && m.skulls === 0 : m.interest === 0))
      .filter((m) => !q || m.label.toLowerCase().includes(q) || m.example.toLowerCase().includes(q))
      .sort((a, b) => a.label.localeCompare(b.label, this.i18n.locale()))
      .slice(0, 80);
  });

  protected readonly catalogOpen = signal(false);
  protected readonly filter = signal('');
  protected readonly tab = signal<MapModType | 'all'>('all');
  protected readonly showLegacy = signal(false);
  protected readonly rows = computed(() => {
    const q = this.filter().trim().toLowerCase();
    const tab = this.tab();
    return this.all()
      .filter((m) => (tab === 'all' || m.type === tab) && (!q || m.label.toLowerCase().includes(q) || m.example.toLowerCase().includes(q)))
      .sort((a, b) => a.label.localeCompare(b.label, this.i18n.locale()));
  });

  protected range(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i);
  }

  protected typeLabel(t: string): string {
    return this.i18n.t('map.type.' + t);
  }

  /** Clicking a skull sets the danger; clicking the already selected one clears it. */
  protected setSkulls(id: string, current: number, n: number): void {
    this.maps.setRank(id, rankOfSkulls(current === n ? 0 : n));
  }

  protected setStars(id: string, current: number, n: number): void {
    this.maps.setInterest(id, current === n ? 0 : n);
  }

  protected openPicker(kind: 'danger' | 'want'): void {
    this.pickQuery.set('');
    this.adding.set(this.adding() === kind ? null : kind);
  }

  /** Clicking outside the "Add" list (or losing focus) closes the selector. */
  protected closePicker(ev: Event): void {
    if (!this.adding()) return;
    const t = ev.target as HTMLElement | null;
    if (t?.closest('.picker, .add')) return;
    this.adding.set(null);
  }

  protected addMod(id: string): void {
    if (this.adding() === 'danger') this.maps.setRank(id, rankOfSkulls(1));
    else this.maps.setInterest(id, 1);
    this.pickQuery.set('');
  }

  /** Property minimum (e.g. rarity >= 50%). Giving a minimum already sets the first star. */
  protected setMin(id: string, key: string, ev: Event): void {
    const v = Number((ev.target as HTMLInputElement).value) || 0;
    this.maps.setMin(key, v);
    if (v > 0 && !this.maps.interest(id)) this.maps.setInterest(id, 1);
  }

  /* ---------------- Quick search ---------------- */

  protected readonly sOpt = signal<SearchOpts>(this.loadOpts());

  protected readonly search = computed(() => {
    this.cfg.config();
    return this.maps.searchBy(this.sOpt());
  });

  /** What each criterion picks up today (modifier names). */
  protected readonly avoidNames = computed(() => this.all().filter((m) => !m.prop && m.skulls >= this.sOpt().avoidSkulls).map((m) => m.label));
  protected readonly wantNames = computed(() => this.all().filter((m) => m.interest >= this.sOpt().minStars).map((m) => m.label));
  protected readonly regexOpen = signal(false);

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(SEARCH_KEY, JSON.stringify(this.sOpt()));
      } catch {
        /* no space left */
      }
    });
  }

  private loadOpts(): SearchOpts {
    try {
      return { ...DEFAULT_OPTS, ...(JSON.parse(localStorage.getItem(SEARCH_KEY) ?? '{}') as Partial<SearchOpts>) };
    } catch {
      return DEFAULT_OPTS;
    }
  }

  protected patchOpt(p: Partial<SearchOpts>): void {
    this.sOpt.update((o) => ({ ...o, ...p }));
  }

  protected modLabels(ids: string[]): string[] {
    return ids.map((id) => this.maps.label(id));
  }

  protected async copySearch(): Promise<void> {
    const s = this.search();
    if (!s.text) return;
    await bridge.clipboard.write(s.text);
    this.flash(this.i18n.t('regex.copied'));
  }

  /* ---------------- Settings ---------------- */

  protected opt(key: 'enabled', ev: Event): void {
    this.cfg.patch('mapInfo', { [key]: (ev.target as HTMLInputElement).checked });
  }

  protected reset(): void {
    if (confirm(this.i18n.t('map.resetConfirm'))) this.maps.resetAll();
  }

  protected openForm(kind: 'build' | 'farm', action: 'new' | 'import'): void {
    this.form.set({ kind, action, text: '', preset: 'currency' });
  }

  protected patchForm(p: Partial<{ text: string; preset: string }>): void {
    const f = this.form();
    if (f) this.form.set({ ...f, ...p });
  }

  protected submitForm(): void {
    const f = this.form();
    if (!f) return;
    if (f.action === 'new') {
      if (!f.text.trim()) return;
      if (f.kind === 'build') this.maps.createProfile(f.text);
      else this.maps.createFarm(f.text, f.preset);
      this.form.set(null);
      return;
    }
    const name = f.kind === 'build' ? this.maps.importProfile(f.text) : this.maps.importFarm(f.text);
    this.flash(name ? this.i18n.t('map.profile.imported', { name }) : this.i18n.t('map.profile.importBad'));
    if (name) this.form.set(null);
  }

  /** "Manage" mode of the Profiles tab (rename and delete) and the profile being renamed. */
  protected readonly manage = signal<'build' | 'farm' | null>(null);
  protected readonly renaming = signal<{ kind: 'build' | 'farm'; from: string } | null>(null);

  /** The default profile is called 'Padrão' internally (it is the key); on screen it shows in the interface language. */
  protected profileLabel(n: string): string {
    return n === 'Padrão' ? this.i18n.t('map.profile.default') : n;
  }

  protected names(kind: 'build' | 'farm'): string[] {
    return kind === 'build' ? this.maps.profileNames() : this.maps.farmNames();
  }

  protected active(kind: 'build' | 'farm'): string {
    const mi = this.cfg.config().mapInfo;
    return kind === 'build' ? mi.profile || 'Padrão' : mi.farmProfile || 'Currency';
  }

  protected choose(kind: 'build' | 'farm', name: string): void {
    if (kind === 'build') this.maps.switchProfile(name);
    else this.maps.switchFarm(name);
  }

  protected toggleManage(kind: 'build' | 'farm'): void {
    this.manage.set(this.manage() === kind ? null : kind);
    this.renaming.set(null);
  }

  protected commitRename(ev: Event): void {
    const r = this.renaming();
    if (!r) return;
    const to = (ev.target as HTMLInputElement).value;
    if (r.kind === 'build') this.maps.renameProfile(r.from, to);
    else this.maps.renameFarm(r.from, to);
    this.renaming.set(null);
  }

  protected removeNamed(kind: 'build' | 'farm', name: string): void {
    if (!confirm(this.i18n.t('map.profile.deleteConfirm', { name: this.profileLabel(name) }))) return;
    if (kind === 'build') this.maps.deleteProfileNamed(name);
    else this.maps.deleteFarmNamed(name);
  }

  protected deleteProfile(kind: 'build' | 'farm'): void {
    const mi = this.cfg.config().mapInfo;
    const name = kind === 'build' ? this.profileLabel(mi.profile || 'Padrão') : mi.farmProfile;
    if (!confirm(this.i18n.t('map.profile.deleteConfirm', { name }))) return;
    if (kind === 'build') this.maps.deleteProfile();
    else this.maps.deleteFarm();
  }

  protected async exportProfile(kind: 'build' | 'farm'): Promise<void> {
    await bridge.clipboard.write(kind === 'build' ? this.maps.exportProfile() : this.maps.exportFarm());
    this.flash(this.i18n.t('map.profile.exported'));
  }

  private flash(msg: string): void {
    this.toast.set(msg);
    setTimeout(() => this.toast.set(''), 3000);
  }
}

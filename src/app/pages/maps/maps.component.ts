import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { bridge } from '../../core/bridge';
import { ConfigService } from '../../core/config.service';
import { DataService } from '../../core/data.service';
import { I18n, TPipe } from '../../core/i18n/i18n';
import { FARM_PRESETS, MapInfoService, rankOfSkulls, skullsOf } from '../../core/map-info.service';
import { MAP_MOD_TYPES, MapModType } from '../../core/map-mods-pt';
import { SEARCH_LIMIT } from '../../core/map-regex';
import type { PriceCurrency, WaystoneRarity } from '../../core/waystone-trade';
import { DEFAULT_TRADE_FILTERS, WaystoneTradeFilters, WaystoneTradeService } from '../../core/waystone-trade.service';
import { IconComponent } from '../../shared/icon.component';
import { ItemSettingsComponent } from '../../shared/feature-settings.component';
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
const TRADE_KEY = 'gde.waystonetrade.v1';
const DEFAULT_OPTS: SearchOpts = { avoid: true, avoidSkulls: 3, find: true, minStars: 1, all: false };
const PRESET_ICON: Record<string, string> = { currency: 'coins', sustain: 'bag', rares: 'skull', custom: 'sliders' };

/**
 * Mapas, em torno de três perguntas do jogador:
 *  - Posso fazer este mapa com a minha build?  → Meus critérios (caveiras) e o overlay do waystone;
 *  - Vale a pena para o meu farm?              → Meus critérios (estrelas) e as estratégias de farm;
 *  - Como acho vários mapas bons no stash?     → Busca rápida (dois critérios independentes).
 */
@Component({
  selector: 'app-maps',
  imports: [TPipe, IconComponent, ItemSettingsComponent, AtlasComponent, SelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:pointerdown)': 'closePicker($event)', '(document:keydown.escape)': 'adding.set(null)' },
  templateUrl: './maps.component.html',
  styleUrl: './maps.component.scss',
})
export class MapsComponent {
  protected data = inject(DataService);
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
  /** Formulário aberto em Configurações: novo/importar, de build ou de farm. */
  protected readonly form = signal<{ kind: 'build' | 'farm'; action: 'new' | 'import'; text: string; preset: string } | null>(null);

  /* ---------------- perfis ativos ---------------- */

  protected readonly buildOptions = computed<SelectOption[]>(() => this.maps.profileNames().map((n) => ({ value: n, label: n })));
  protected readonly farmOptions = computed<SelectOption[]>(() => this.maps.farmNames().map((n) => ({ value: n, label: n })));
  protected readonly presetOptions = computed<SelectOption[]>(() => [
    ...FARM_PRESETS.map((p) => ({ value: p.id, label: this.i18n.t('map.preset.' + p.id) })),
    { value: 'copy', label: this.i18n.t('map.preset.copy') },
  ]);

  /* ---------------- Meus critérios ---------------- */

  private readonly all = computed(() => {
    this.cfg.config(); // recalcula quando caveiras e estrelas mudam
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
      .sort((a, b) => b.skulls - a.skulls || a.label.localeCompare(b.label, 'pt-BR')),
  );
  protected readonly wantList = computed(() =>
    this.all()
      .filter((m) => m.interest > 0)
      .sort((a, b) => b.interest - a.interest || a.label.localeCompare(b.label, 'pt-BR')),
  );

  /** Seletor "Adicionar": qual lista está recebendo e o texto da busca. */
  protected readonly adding = signal<'danger' | 'want' | null>(null);
  protected readonly pickQuery = signal('');
  protected readonly pickList = computed(() => {
    const kind = this.adding();
    if (!kind) return [];
    const q = this.pickQuery().trim().toLowerCase();
    return this.all()
      .filter((m) => (kind === 'danger' ? !m.prop && m.skulls === 0 : m.interest === 0))
      .filter((m) => !q || m.label.toLowerCase().includes(q) || m.example.toLowerCase().includes(q))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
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
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  });

  protected range(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i);
  }

  protected typeLabel(t: string): string {
    return this.i18n.t('map.type.' + t);
  }

  /** Clicar numa caveira define o perigo; clicar na que já está marcada zera. */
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

  /** Clicar fora da lista de "Adicionar" (ou perder o foco) fecha o seletor. */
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

  /** Mínimo da propriedade (ex.: raridade >= 50%). Dar um mínimo já marca a primeira estrela. */
  protected setMin(id: string, key: string, ev: Event): void {
    const v = Number((ev.target as HTMLInputElement).value) || 0;
    this.maps.setMin(key, v);
    if (v > 0 && !this.maps.interest(id)) this.maps.setInterest(id, 1);
  }

  /* ---------------- Busca rápida ---------------- */

  protected readonly sOpt = signal<SearchOpts>(this.loadOpts());

  protected readonly search = computed(() => {
    this.cfg.config();
    return this.maps.searchBy(this.sOpt());
  });

  /** O que cada critério pega hoje (nomes dos modificadores). */
  protected readonly avoidNames = computed(() => this.all().filter((m) => !m.prop && m.skulls >= this.sOpt().avoidSkulls).map((m) => m.label));
  protected readonly wantNames = computed(() => this.all().filter((m) => m.interest >= this.sOpt().minStars).map((m) => m.label));
  protected readonly regexOpen = signal(false);

  constructor() {
    effect(() => {
      try {
        localStorage.setItem(SEARCH_KEY, JSON.stringify(this.sOpt()));
        localStorage.setItem(TRADE_KEY, JSON.stringify(this.tOpt()));
      } catch {
        /* sem espaço */
      }
    });
    // Ligas e IDs do trade só quando a Busca rápida é aberta (cache do processo principal).
    effect(() => {
      if (this.view() === 'search') void this.trade.load();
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

  /* ---------------- Buscar no Trade ---------------- */

  protected readonly trade = inject(WaystoneTradeService);
  protected readonly tOpt = signal<WaystoneTradeFilters>(this.loadTradeOpts());
  protected readonly rarities: WaystoneRarity[] = ['any', 'normal', 'magic', 'rare'];
  protected readonly currencies: { id: PriceCurrency; en: string }[] = [
    { id: 'exalted', en: 'Exalted Orb' },
    { id: 'divine', en: 'Divine Orb' },
  ];
  protected readonly leagueOptions = computed<SelectOption[]>(() => {
    const list = this.trade.leagues();
    const cur = this.trade.league();
    const opts = list.map((l) => ({ value: l.id, label: l.text }));
    return opts.some((o) => o.value === cur) ? opts : [{ value: cur, label: cur }, ...opts];
  });
  protected readonly tradeBusy = signal(false);
  /** Mods do Guia que a última busca no trade deixou de fora. */
  protected readonly tradeSkipped = signal<string[]>([]);

  private loadTradeOpts(): WaystoneTradeFilters {
    try {
      return { ...DEFAULT_TRADE_FILTERS, ...(JSON.parse(localStorage.getItem(TRADE_KEY) ?? '{}') as Partial<WaystoneTradeFilters>) };
    } catch {
      return DEFAULT_TRADE_FILTERS;
    }
  }

  protected patchTrade(p: Partial<WaystoneTradeFilters>): void {
    this.tOpt.update((o) => ({ ...o, ...p }));
  }

  /** Campos numéricos: tier entre 1 e 16 (mín ≤ máx); preço ≥ 0. Vazio volta ao padrão. */
  protected tradeNum(key: 'tierMin' | 'tierMax' | 'priceMin' | 'priceMax', ev: Event, fallback: number): void {
    const el = ev.target as HTMLInputElement;
    let v = el.value === '' ? fallback : Number(el.value);
    if (!Number.isFinite(v)) v = fallback;
    const o = this.tOpt();
    if (key === 'tierMin' || key === 'tierMax') {
      v = Math.min(16, Math.max(1, Math.round(v)));
      if (key === 'tierMin' && v > o.tierMax) this.patchTrade({ tierMax: v });
      if (key === 'tierMax' && v < o.tierMin) this.patchTrade({ tierMin: v });
    } else v = Math.max(0, v);
    this.patchTrade({ [key]: v });
    el.value = key.startsWith('price') && !v ? '' : String(v);
  }

  protected async openTrade(): Promise<void> {
    this.tradeBusy.set(true);
    try {
      const r = await this.trade.open(this.sOpt(), this.tOpt());
      if ('error' in r) {
        this.flash(this.i18n.t('mp.t.error', { msg: r.error }));
        return;
      }
      this.tradeSkipped.set(r.skipped);
      this.flash(this.i18n.t('mp.t.opened', { league: r.league }));
    } finally {
      this.tradeBusy.set(false);
    }
  }

  protected async copySearch(): Promise<void> {
    const s = this.search();
    if (!s.text) return;
    await bridge.clipboard.write(s.text);
    this.flash(this.i18n.t('regex.copied'));
  }

  /* ---------------- Configurações ---------------- */

  protected opt(key: 'enabled' | 'compact' | 'hideNeutral', ev: Event): void {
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

  /** Modo "Gerenciar" da aba Perfis (renomear e apagar) e o perfil sendo renomeado. */
  protected readonly manage = signal<'build' | 'farm' | null>(null);
  protected readonly renaming = signal<{ kind: 'build' | 'farm'; from: string } | null>(null);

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
    if (!confirm(this.i18n.t('map.profile.deleteConfirm', { name }))) return;
    if (kind === 'build') this.maps.deleteProfileNamed(name);
    else this.maps.deleteFarmNamed(name);
  }

  protected deleteProfile(kind: 'build' | 'farm'): void {
    const mi = this.cfg.config().mapInfo;
    const name = kind === 'build' ? mi.profile : mi.farmProfile;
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

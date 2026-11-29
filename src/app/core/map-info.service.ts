import { Injectable, computed, inject } from '@angular/core';
import { ConfigService } from './config.service';
import { DataService } from './data.service';
import type { ParsedItem } from './item-parser';
import { MapInfo, parseMap } from './map-parser';
import { MAP_MOD_DEFAULT_RANKS, MAP_MOD_LABELS, MAP_PROP_MODS } from './map-mods-pt';
import { I18n } from './i18n/i18n';
import { FindMode, MAP_PROPS, MapSearch, atLeastNum, buildMapSearch, buildMapTokens } from './map-regex';

export const RANK_COUNT = 5;

/**
 * Caveiras na interface: 0 = sem caveira, 1 = ☠ (atenção, nota 2), 2 = ☠☠ (perigoso, nota 3),
 * 3 = ☠☠☠ (evitar, nota 4). A nota 1 ("tranquilo") conta como sem caveira.
 */
export function skullsOf(rank: number): number {
  return rank >= 2 ? Math.min(3, rank - 1) : 0;
}
export function rankOfSkulls(skulls: number): number {
  return skulls > 0 ? skulls + 1 : 0;
}
export const STAR_COUNT = 3;

/** Notas dos modificadores de mapa (padrão + ajustes do jogador) e leitura de waystones. */
@Injectable({ providedIn: 'root' })
export class MapInfoService {
  private cfg = inject(ConfigService);
  private data = inject(DataService);
  private i18n = inject(I18n);

  /**
   * Rótulo do modificador no idioma do JOGO (Configurações → Idioma): em inglês, o texto oficial do jogo
   * (como no PoE2DB); em português, o rótulo curto em pt-BR (ainda não há texto oficial em português para todos).
   */
  label(id: string): string {
    if (this.data.namesMode() === 'en') {
      const def = this.data.mapMods().find((m) => m.id === id);
      if (def?.prop) return MAP_PROPS.find((p) => p.key === def.prop)?.label ?? id;
      return def?.patterns[0]?.join(' / ') ?? (id === '000' ? 'Unknown modifiers' : id);
    }
    return MAP_MOD_LABELS[id] ?? id;
  }

  rank(id: string): number {
    const custom = this.cfg.config().mapInfo.ranks[id];
    return custom ?? MAP_MOD_DEFAULT_RANKS[id] ?? 0;
  }

  isHidden(id: string): boolean {
    return !!this.cfg.config().mapInfo.hidden[id];
  }

  setRank(id: string, rank: number): void {
    this.cfg.update((c) => ({ ...c, mapInfo: { ...c.mapInfo, ranks: { ...c.mapInfo.ranks, [id]: rank } } }));
  }

  cycleRank(id: string): void {
    this.setRank(id, (this.rank(id) + 1) % RANK_COUNT);
  }

  setHidden(id: string, hidden: boolean): void {
    this.cfg.update((c) => ({ ...c, mapInfo: { ...c.mapInfo, hidden: { ...c.mapInfo.hidden, [id]: hidden } } }));
  }

  resetAll(): void {
    this.cfg.update((c) => ({ ...c, mapInfo: { ...c.mapInfo, ranks: {}, hidden: {} } }));
  }

  /* ---------------- Perfis (notas por build) ---------------- */

  readonly profileNames = computed(() => {
    const mi = this.cfg.config().mapInfo;
    const cur = mi.profile || 'Padrão';
    return [cur, ...Object.keys(mi.profiles ?? {}).filter((n) => n !== cur)].sort((a, b) => a.localeCompare(b));
  });

  /** Troca de perfil: guarda as notas atuais no perfil ativo e carrega as do outro. */
  switchProfile(name: string): void {
    this.cfg.update((c) => {
      const mi = c.mapInfo;
      if (name === mi.profile) return c;
      const profiles = { ...(mi.profiles ?? {}), [mi.profile || 'Padrão']: { ranks: mi.ranks, hidden: mi.hidden } };
      const next = profiles[name] ?? { ranks: {}, hidden: {} };
      delete profiles[name];
      return { ...c, mapInfo: { ...mi, profile: name, profiles, ranks: next.ranks, hidden: next.hidden } };
    });
  }

  /** Novo perfil começa como cópia do atual. */
  createProfile(name: string): void {
    name = name.trim();
    if (!name || this.profileNames().includes(name)) return;
    this.cfg.update((c) => {
      const mi = c.mapInfo;
      const profiles = { ...(mi.profiles ?? {}), [mi.profile || 'Padrão']: { ranks: mi.ranks, hidden: mi.hidden } };
      return { ...c, mapInfo: { ...mi, profile: name, profiles } };
    });
  }

  /** Apaga o perfil ativo e passa para outro (sempre sobra pelo menos um). */
  deleteProfile(): void {
    const others = this.profileNames().filter((n) => n !== this.cfg.config().mapInfo.profile);
    if (!others.length) return;
    this.cfg.update((c) => {
      const mi = c.mapInfo;
      const profiles = { ...(mi.profiles ?? {}) };
      const next = profiles[others[0]];
      delete profiles[others[0]];
      return { ...c, mapInfo: { ...mi, profile: others[0], profiles, ranks: next.ranks, hidden: next.hidden } };
    });
  }

  /** Renomeia um perfil de risco (ativo ou não). */
  renameProfile(from: string, to: string): void {
    to = to.trim().slice(0, 40);
    if (!to || to === from || this.profileNames().includes(to)) return;
    this.cfg.update((c) => {
      const mi = c.mapInfo;
      if ((mi.profile || 'Padrão') === from) return { ...c, mapInfo: { ...mi, profile: to } };
      const profiles = { ...(mi.profiles ?? {}) };
      if (!profiles[from]) return c;
      profiles[to] = profiles[from];
      delete profiles[from];
      return { ...c, mapInfo: { ...mi, profiles } };
    });
  }

  /** Apaga um perfil de risco pelo nome (sempre sobra pelo menos um). */
  deleteProfileNamed(name: string): void {
    if (this.profileNames().length < 2) return;
    if ((this.cfg.config().mapInfo.profile || 'Padrão') === name) return this.deleteProfile();
    this.cfg.update((c) => {
      const profiles = { ...(c.mapInfo.profiles ?? {}) };
      delete profiles[name];
      return { ...c, mapInfo: { ...c.mapInfo, profiles } };
    });
  }

  renameFarm(from: string, to: string): void {
    to = to.trim().slice(0, 40);
    if (!to || to === from || this.farmNames().includes(to)) return;
    this.cfg.update((c) => {
      const mi = c.mapInfo;
      if ((mi.farmProfile || 'Currency') === from) return { ...c, mapInfo: { ...mi, farmProfile: to } };
      const farmProfiles = { ...(mi.farmProfiles ?? {}) };
      if (!farmProfiles[from]) return c;
      farmProfiles[to] = farmProfiles[from];
      delete farmProfiles[from];
      return { ...c, mapInfo: { ...mi, farmProfiles } };
    });
  }

  deleteFarmNamed(name: string): void {
    if (this.farmNames().length < 2) return;
    if ((this.cfg.config().mapInfo.farmProfile || 'Currency') === name) return this.deleteFarm();
    this.cfg.update((c) => {
      const farmProfiles = { ...(c.mapInfo.farmProfiles ?? {}) };
      delete farmProfiles[name];
      return { ...c, mapInfo: { ...c.mapInfo, farmProfiles } };
    });
  }

  /** Perfil em texto (para compartilhar junto com guias de build). */
  exportProfile(): string {
    const mi = this.cfg.config().mapInfo;
    return JSON.stringify({ app: 'guia-do-exilado', kind: 'map-profile', name: mi.profile, ranks: mi.ranks, hidden: mi.hidden });
  }

  /** Importa um perfil exportado; devolve o nome ou '' se o texto não for válido. */
  importProfile(text: string): string {
    try {
      const o = JSON.parse(text.trim());
      if (o?.kind !== 'map-profile' || typeof o.ranks !== 'object') return '';
      const clean = (r: Record<string, unknown>, ok: (v: unknown) => boolean) =>
        Object.fromEntries(Object.entries(r ?? {}).filter(([k, v]) => /^\d{3}$/.test(k) && ok(v)));
      const ranks = clean(o.ranks, (v) => Number.isInteger(v) && (v as number) >= 0 && (v as number) < RANK_COUNT) as Record<string, number>;
      const hidden = clean(o.hidden, (v) => typeof v === 'boolean') as Record<string, boolean>;
      let name = String(o.name || 'Importado').slice(0, 40);
      while (this.profileNames().includes(name)) name += ' (2)';
      this.cfg.update((c) => {
        const mi = c.mapInfo;
        const profiles = { ...(mi.profiles ?? {}), [mi.profile || 'Padrão']: { ranks: mi.ranks, hidden: mi.hidden } };
        return { ...c, mapInfo: { ...mi, profile: name, profiles, ranks, hidden } };
      });
      return name;
    } catch {
      return '';
    }
  }

  /* ---------------- Regex de waystones ---------------- */

  private readonly tokens = computed(() => buildMapTokens(this.data.mapMods()));

  /**
   * Busca de waystones: evitar (nota >= avoidMin), encontrar (interesse) e mínimos das propriedades.
   * mode: 'avoid' | 'find' | 'combine'.
   */
  search(mode: 'avoid' | 'find' | 'combine', avoidMin: number, findMode: FindMode): MapSearch {
    const mi = this.cfg.config().mapInfo;
    // Mods antigos não rolam mais: ficam fora da busca (economiza os 250 caracteres).
    const mods = this.data.mapMods().filter((m) => m.id !== '000' && !m.legacy);
    const avoid = mods
      .filter((m) => !m.prop && this.rank(m.id) >= avoidMin)
      .sort((a, b) => this.rank(b.id) - this.rank(a.id))
      .map((m) => m.id);
    const want = mods
      .filter((m) => this.interest(m.id) >= (findMode === 'priority' ? 3 : 1))
      .sort((a, b) => this.interest(b.id) - this.interest(a.id))
      .map((m) => m.id);
    return buildMapSearch(
      {
        avoid,
        want,
        findMode: findMode === 'all' ? 'all' : 'any',
        mins: {},
        useAvoid: mode !== 'find',
        useFind: mode !== 'avoid',
      },
      this.searchTokens(),
    );
  }

  /**
   * Mods que cada critério da Busca rápida pega (ids do Guia, mais importantes primeiro): perigosos a partir de
   * N caveiras e desejados a partir de N estrelas (inclui as propriedades, ex.: "p-rarity"). Usado pela busca
   * do jogo (regex) e pelo "Buscar no Trade".
   */
  searchModsBy(o: { avoidSkulls: number; minStars: number }): { avoid: string[]; want: string[] } {
    const mods = this.data.mapMods().filter((m) => m.id !== '000' && !m.legacy);
    const avoidMin = rankOfSkulls(Math.max(1, o.avoidSkulls));
    const avoid = mods
      .filter((m) => !m.prop && this.rank(m.id) >= avoidMin)
      .sort((a, b) => this.rank(b.id) - this.rank(a.id))
      .map((m) => m.id);
    const want = mods
      .filter((m) => this.interest(m.id) >= Math.max(1, o.minStars))
      .sort((a, b) => this.interest(b.id) - this.interest(a.id))
      .map((m) => m.id);
    return { avoid, want };
  }

  /**
   * Busca por dois critérios independentes: excluir perigosos (a partir de N caveiras) e/ou
   * encontrar interessantes (a partir de N estrelas; "all" = todos os desejados, senão pelo menos um).
   */
  searchBy(o: { avoid: boolean; avoidSkulls: number; find: boolean; minStars: number; all: boolean }): MapSearch {
    const { avoid, want } = this.searchModsBy(o);
    return buildMapSearch(
      { avoid, want, findMode: o.all ? 'all' : 'any', mins: {}, useAvoid: o.avoid, useFind: o.find },
      this.searchTokens(),
    );
  }

  /** Aplica um modelo de farm ao perfil atual (troca as estrelas e os mínimos). "custom" não mexe em nada. */
  applyFarmPreset(id: string): void {
    const p = FARM_PRESETS.find((x) => x.id === id);
    if (!p || id === 'custom') return;
    this.cfg.update((c) => ({ ...c, mapInfo: { ...c.mapInfo, interest: { ...p.interest }, mins: { ...p.mins } } }));
  }

  /** Qual modelo o perfil de farm atual segue (ou "custom" se foi mexido). */
  farmPresetId(): string {
    const mi = this.cfg.config().mapInfo;
    const cur = Object.fromEntries(Object.entries(mi.interest ?? {}).filter(([, v]) => (v as number) > 0));
    for (const p of FARM_PRESETS) {
      if (p.id === 'custom') continue;
      const a = Object.keys(p.interest);
      if (a.length === Object.keys(cur).length && a.every((k) => cur[k] === p.interest[k])) return p.id;
    }
    return 'custom';
  }

  /**
   * Tokens da busca: os mods + as propriedades com estrela, que viram "valor >= mínimo"
   * (sem mínimo: qualquer valor positivo). Ex.: raridade >= 50 → em rarity: \+?(5\d|[6-9]\d|\d{3})%
   */
  private searchTokens(): Map<string, string> {
    const map = new Map(this.tokens());
    const mins = this.cfg.config().mapInfo.mins ?? {};
    for (const p of MAP_PROP_MODS) {
      const prop = MAP_PROPS.find((x) => x.key === p.key);
      if (prop) map.set(p.id, prop.prefix + atLeastNum(Math.max(1, mins[p.key] ?? 0)) + '%');
    }
    return map;
  }

  /* ---------------- Interesse (farm) ---------------- */

  interest(id: string): number {
    return this.cfg.config().mapInfo.interest?.[id] ?? 0;
  }

  /** Estrelas: 0 → ★ (interessante) → ★★ (desejável) → ★★★ (prioritário) → 0. */
  cycleInterest(id: string): void {
    this.setInterest(id, (this.interest(id) + 1) % (STAR_COUNT + 1));
  }

  setInterest(id: string, v: number): void {
    this.cfg.update((c) => ({ ...c, mapInfo: { ...c.mapInfo, interest: { ...c.mapInfo.interest, [id]: v } } }));
  }

  setMin(key: string, v: number): void {
    const n = Math.max(0, Math.min(199, Math.floor(v) || 0));
    this.cfg.update((c) => ({ ...c, mapInfo: { ...c.mapInfo, mins: { ...c.mapInfo.mins, [key]: n } } }));
  }

  readonly farmNames = computed(() => {
    const mi = this.cfg.config().mapInfo;
    const cur = mi.farmProfile || 'Currency';
    return [cur, ...Object.keys(mi.farmProfiles ?? {}).filter((n) => n !== cur)].sort((a, b) => a.localeCompare(b));
  });

  switchFarm(name: string): void {
    this.cfg.update((c) => {
      const mi = c.mapInfo;
      if (name === mi.farmProfile) return c;
      const farmProfiles = { ...(mi.farmProfiles ?? {}), [mi.farmProfile || 'Currency']: { interest: mi.interest, mins: mi.mins } };
      const next = farmProfiles[name] ?? { interest: {}, mins: {} };
      delete farmProfiles[name];
      return { ...c, mapInfo: { ...mi, farmProfile: name, farmProfiles, interest: next.interest, mins: next.mins } };
    });
  }

  /** Novo perfil de farm: a partir de um modelo (Currency, Gold...) ou cópia do atual. */
  createFarm(name: string, preset?: string): void {
    name = name.trim();
    if (!name || this.farmNames().includes(name)) return;
    const p = FARM_PRESETS.find((x) => x.id === preset);
    this.cfg.update((c) => {
      const mi = c.mapInfo;
      const farmProfiles = { ...(mi.farmProfiles ?? {}), [mi.farmProfile || 'Currency']: { interest: mi.interest, mins: mi.mins } };
      const interest = p ? { ...p.interest } : { ...mi.interest };
      const mins = p ? { ...p.mins } : { ...mi.mins };
      return { ...c, mapInfo: { ...mi, farmProfile: name, farmProfiles, interest, mins } };
    });
  }

  deleteFarm(): void {
    const others = this.farmNames().filter((n) => n !== this.cfg.config().mapInfo.farmProfile);
    if (!others.length) return;
    this.cfg.update((c) => {
      const mi = c.mapInfo;
      const farmProfiles = { ...(mi.farmProfiles ?? {}) };
      const next = farmProfiles[others[0]];
      delete farmProfiles[others[0]];
      return { ...c, mapInfo: { ...mi, farmProfile: others[0], farmProfiles, interest: next.interest, mins: next.mins } };
    });
  }

  exportFarm(): string {
    const mi = this.cfg.config().mapInfo;
    return JSON.stringify({ app: 'guia-do-exilado', kind: 'farm-profile', v: 2, name: mi.farmProfile, interest: mi.interest, mins: mi.mins });
  }

  importFarm(text: string): string {
    try {
      const o = JSON.parse(text.trim());
      if (o?.kind !== 'farm-profile' || typeof o.interest !== 'object') return '';
      // Perfis exportados antes da escala de 3 estrelas (sem "v") tinham 1 = desejável e 2 = prioritário.
      const legacy = o.v !== 2;
      const interest = Object.fromEntries(
        Object.entries(o.interest ?? {})
          .filter(([k, v]) => /^(\d{3}|p-[A-Za-z]+)$/.test(k) && [0, 1, 2, 3].includes(v as number))
          .map(([k, v]) => [k, legacy && (v as number) > 0 ? Math.min(3, (v as number) + 1) : v]),
      ) as Record<string, number>;
      const mins = Object.fromEntries(
        Object.entries(o.mins ?? {}).filter(([k, v]) => MAP_PROPS.some((p) => p.key === k) && Number.isInteger(v) && (v as number) >= 0 && (v as number) < 200),
      ) as Record<string, number>;
      let name = String(o.name || 'Importado').slice(0, 40);
      while (this.farmNames().includes(name)) name += ' (2)';
      this.cfg.update((c) => {
        const mi = c.mapInfo;
        const farmProfiles = { ...(mi.farmProfiles ?? {}), [mi.farmProfile || 'Currency']: { interest: mi.interest, mins: mi.mins } };
        return { ...c, mapInfo: { ...mi, farmProfile: name, farmProfiles, interest, mins } };
      });
      return name;
    } catch {
      return '';
    }
  }

  isMap(item: ParsedItem | null): boolean {
    return !!item && (/waystone/i.test(item.itemClass) || /waystone/i.test(item.base));
  }

  parse(item: ParsedItem): MapInfo {
    const info = parseMap(
      item,
      this.data.mapMods(),
      (id) => this.rank(id),
      (id) => this.isHidden(id),
      (id) => this.label(id),
    );
    for (const m of info.mods) m.interest = this.interest(m.id);
    // Propriedades com estrela (raridade, pack size...): bate o mínimo (ou qualquer valor > 0)?
    // As que batem entram como "modificador desejado" no overlay.
    const mins = this.cfg.config().mapInfo.mins ?? {};
    for (const sm of info.summary) {
      const key = MAP_PROPS.find((p) => p.label === sm.prop)?.key;
      if (!key) continue;
      const id = 'p-' + key;
      const star = this.interest(id);
      const min = mins[key] ?? 0;
      if (!star && !min) continue;
      const val = parseInt(sm.value.replace(/[^\d-]/g, ''), 10) || 0;
      sm.ok = val >= Math.max(1, min);
      if (star && sm.ok) info.mods.push({ id, type: 'props', label: this.label(id), value: sm.value, rank: 0, interest: star });
    }
    return info;
  }
}

/**
 * Modelos de perfil de farm (interesse: 3 estrelas = prioritário, 2 = desejável, 1 = interessante).
 * IDs dos modificadores: public/data/map-mods.json.
 */
export const FARM_PRESETS: { id: string; interest: Record<string, number>; mins: Record<string, number> }[] = [
  { id: 'currency', interest: { 'p-quantity': 3, 'p-rarity': 2, 'p-monsterRarity': 2 }, mins: {} },
  { id: 'sustain', interest: { 'p-waystones': 3, 'p-pack': 2 }, mins: {} },
  { id: 'rares', interest: { 'p-monsterRarity': 3, '013': 3, 'p-pack': 2 }, mins: {} },
  { id: 'custom', interest: {}, mins: {} },
];

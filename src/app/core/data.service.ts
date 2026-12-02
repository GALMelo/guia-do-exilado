import { CURRENT_WAYSTONE_MODS, MAP_PROP_MODS } from '../features/maps/map-mods-pt';
import { Injectable, computed, inject, signal } from '@angular/core';
import { ConfigService } from './config.service';
import { GAME_TERMS } from './game-terms';
import { swapGameTerms } from './game-text';
import type { AreaInfo, FlatStep, GemInfo, GuideFile } from './models';
import type { MapModDef } from '../features/maps/map-parser';

export interface CampaignBonus {
  act: number;
  cat: 'resist' | 'spirit' | 'passive' | 'vitals' | 'choice' | 'other';
  title: string;
  where: string;
  area: string | null;
  how: string;
  value?: number;
  options?: string[];
  warn?: string;
  /** Only after finishing everything (last step of the act). */
  atEnd?: boolean;
  /** Text as written, before the game words are swapped (used by the search). Filled at load time. */
  written?: string;
}

@Injectable({ providedIn: 'root' })
export class DataService {
  readonly areas = signal<AreaInfo[]>([]);
  readonly gems = signal<GemInfo[]>([]);
  private readonly guidePt = signal<GuideFile | null>(null);
  /** English of the steps (by id): title and notes. Empty until loaded. */
  private readonly guideEn = signal<Record<string, { title?: string; notes?: string[] }>>({});
  /** Campaign guide in the interface language (the base text is in Portuguese; English comes from data/en/guide.json). */
  readonly guide = computed<GuideFile | null>(() => {
    const g = this.guidePt();
    const en = this.guideEn();
    if (!g || this.cfg.config().ui?.lang !== 'en' || !Object.keys(en).length) return g;
    return { ...g, acts: g.acts.map((a) => ({ ...a, steps: a.steps.map((s) => (en[s.id] ? { ...s, title: en[s.id].title ?? s.title, notes: en[s.id].notes ?? s.notes } : s)) })) };
  });
  readonly mapMods = signal<MapModDef[]>([]);
  /** Permanent campaign bonuses (community guide checked against poe2db). */
  private readonly bonusesPt = signal<CampaignBonus[]>([]);
  private readonly bonusesEn = signal<Partial<CampaignBonus>[]>([]);
  readonly bonuses = computed<CampaignBonus[]>(() => {
    const pt = this.bonusesPt();
    const en = this.bonusesEn();
    const list = this.cfg.config().ui?.lang !== 'en' || en.length !== pt.length ? pt : pt.map((b, i) => ({ ...b, ...en[i] }));
    // Game names and terms follow the game language; `where` stays as written (it is localized when shown).
    return list.map((b) => ({
      ...b,
      written: [b.title, b.how, ...(b.options ?? []), b.warn].filter(Boolean).join(' '),
      title: this.localize(b.title),
      how: this.localize(b.how),
      options: b.options?.map((o) => this.localize(o)),
      warn: b.warn && this.localize(b.warn),
    }));
  });
  /** Portuguese names (poe2db): classes, bases, uniques and areas, indexed by the English name. */
  readonly namesPt = signal<{ classes: Record<string, string>; bases: Record<string, string>; uniques: Record<string, string>; areas: Record<string, string>; items: Record<string, string>; monsters: Record<string, string> }>({ classes: {}, bases: {}, uniques: {}, areas: {}, items: {}, monsters: {} });
  private cfg = inject(ConfigService);
  readonly loaded = signal(false);

  readonly areaMap = computed(() => new Map(this.areas().map((a) => [a.id, a])));

  readonly allSteps = computed<FlatStep[]>(() => {
    const g = this.guide();
    if (!g) return [];
    return g.acts.flatMap((a) => a.steps.map((s) => ({ ...s, act: a.act, draft: !!a.draft })));
  });

  async load(): Promise<void> {
    if (this.loaded()) return;
    const [areas, gems, guide, mapMods] = await Promise.all([
      fetch('data/areas.json').then((r) => r.json()),
      fetch('data/gems.json').then((r) => r.json()),
      fetch('data/guide.json').then((r) => r.json()),
      fetch('data/map-mods.json').then((r) => r.json()),
    ]);
    try {
      const n = await fetch('data/names-pt.json').then((r) => r.json());
      this.namesPt.set({ classes: n.classes ?? {}, bases: n.bases ?? {}, uniques: n.uniques ?? {}, areas: n.areas ?? {}, items: n.items ?? {}, monsters: n.monsters ?? {} });
    } catch {
      /* no translation: stays in English */
    }
    this.mapMods.set([
      ...MAP_PROP_MODS.map((p) => ({ id: p.id, type: 'props' as const, patterns: [], prop: p.key })),
      ...(mapMods.mods as MapModDef[]).map((m) => ({ ...m, legacy: m.id !== '000' && !CURRENT_WAYSTONE_MODS.has(m.id) })),
    ]);
    try {
      const b = await fetch('data/campaign-bonuses.json').then((r) => r.json());
      this.bonusesPt.set(b.bonuses ?? []);
    } catch {
      /* without the list: the Rewards tab stays empty */
    }
    // Campaign English (the English interface uses these texts; without the file, it stays in Portuguese).
    try {
      const [g, b] = await Promise.all([fetch('data/en/guide.json').then((r) => r.json()), fetch('data/en/campaign-bonuses.json').then((r) => r.json())]);
      this.guideEn.set(g);
      this.bonusesEn.set(b);
    } catch {
      /* no translation: stays in Portuguese */
    }
    this.areas.set(areas.areas);
    this.gems.set(gems.gems);
    this.guidePt.set(guide);
    this.loaded.set(true);
  }

  area(id: string | null | undefined): AreaInfo | undefined {
    return id ? this.areaMap().get(id.toLowerCase()) : undefined;
  }

  areaName(id: string | null | undefined): string {
    if (!id) return '';
    const en = this.area(id)?.name ?? id;
    return this.gameName(en, 'areas');
  }

  /** Portuguese name of a game (English) name, if it exists. */
  ptName(en: string, kind?: 'classes' | 'bases' | 'uniques' | 'areas' | 'items' | 'monsters'): string | undefined {
    const n = this.namesPt();
    if (!en) return undefined;
    if (kind) return n[kind][en];
    return n.uniques[en] ?? n.items[en] ?? n.monsters[en] ?? n.bases[en] ?? n.classes[en] ?? n.areas[en];
  }

  /** Formats a game name according to the preference: English, Portuguese or both. */
  /** Game name in the chosen language (Settings → Language): English only or Portuguese only. */
  gameName(en: string, kind?: 'classes' | 'bases' | 'uniques' | 'areas' | 'items' | 'monsters'): string {
    if (this.namesMode() === 'en') return en;
    return this.ptName(en, kind) ?? en;
  }

  /** Game term (rarity, item state, category) in the language chosen for the game. */
  term(key: string): string {
    const t = GAME_TERMS[key];
    return t ? (this.namesMode() === 'pt' ? t.pt : t.en) : key;
  }

  namesMode(): 'en' | 'pt' {
    return this.cfg.config().ui?.gameNames === 'pt' ? 'pt' : 'en';
  }

  /** English → Portuguese pairs (areas, bosses, items), longest first, to translate free text in the guide. */
  private readonly ptPairs = computed(() => {
    const n = this.namesPt();
    const pairs: [string, string][] = [];
    for (const dict of [n.areas, n.monsters, n.items, n.uniques])
      for (const [en, pt] of Object.entries(dict)) if (en.length > 3 && pt && pt !== en) pairs.push([en, pt]);
    const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return pairs
      .sort((a, b) => b[0].length - a[0].length)
      .map(([en, pt]) => ({ en, pt, article: /^(O|A|Os|As) /.test(pt), re: new RegExp('(^|[^\\p{L}])(The )?' + esc(en) + '(?![\\p{L}])', 'gu') }));
  });

  /** Takes the game names and terms mentioned in the text (guides, campaign, builds) to the game language, whatever the text language. */
  localize(text: string): string {
    if (!text) return text;
    const mode = this.namesMode();
    const names = this.namesPt();
    const setup = mode + (this.cfg.config().ui?.lang ?? '');
    if (names !== this.localizeNames || setup !== this.localizeSetup) {
      this.localizeCache.clear();
      this.localizeNames = names;
      this.localizeSetup = setup;
    }
    const hit = this.localizeCache.get(text);
    if (hit !== undefined) return hit;
    const done = this.localizeRaw(text, mode);
    if (this.localizeCache.size > 2000) this.localizeCache.clear();
    this.localizeCache.set(text, done);
    return done;
  }

  private localizeCache = new Map<string, string>();
  private localizeNames: unknown = null;
  private localizeSetup = '';

  private localizeRaw(text: string, mode: 'en' | 'pt'): string {
    let out = text;
    if (mode === 'pt') {
      const english = this.cfg.config().ui?.lang === 'en';
      for (const { en, pt, article, re } of this.ptPairs()) {
        if (!out.includes(en)) continue;
        // An English "The" goes away when the Portuguese name brings its own article, or in Portuguese text.
        out = out.replace(re, (_m, pre: string, the?: string) => pre + (english && !article ? (the ?? '') : '') + pt);
      }
    }
    return swapGameTerms(out, mode);
  }

  /** Act (1..7) of an area from the log; 8 = endgame. */
  actOf(areaId: string | null | undefined): number | null {
    if (!areaId) return null;
    const a = this.area(areaId);
    if (a) return a.act;
    const m = /^c?_?g(\d)_/.exec(areaId) || /^p(\d)_/.exec(areaId);
    if (!m) return null;
    return areaId.startsWith('p') ? 4 + Number(m[1]) : Number(m[1]);
  }

  isTown(areaId: string | null | undefined): boolean {
    return !!areaId && (/_town$/.test(areaId) || /^hideout/.test(areaId));
  }

  isHideout(areaId: string | null | undefined): boolean {
    return !!areaId && /^hideout/i.test(areaId);
  }
}

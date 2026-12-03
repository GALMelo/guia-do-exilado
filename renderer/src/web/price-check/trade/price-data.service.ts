import { Injectable, signal } from '@angular/core';
import { bridge } from '../../background/bridge';

/** Trade site data (English), downloaded by the main process and kept on disk for 12 h. */
interface RawStat {
  id: string;
  text: string;
  type: string;
  /** Modifiers with a list of options (e.g. the anoint "Allocates #"). */
  option?: { options?: { id: number | string; text: string }[] };
}

/** Rune, soul core or idol and the effect it gives on each equipment type (Exiled Exchange 2 data, MIT). */
/** Oils (distilled emotions) of an anoint, by the index used in `map`. */
export interface AnointData {
  oils: { id: string; en: string; pt: string; icon: string }[];
  map: Record<string, number[]>;
}

export interface Augment {
  name: string;
  kind: 'rune' | 'soulcore' | 'idol' | 'other';
  tier: string;
  icon: string;
  effects: { cats: string[]; text: string; values: number[]; id: string }[];
}

interface OptionStat {
  id: string;
  type: string;
  pre: string;
  post: string;
  options: Map<string, number | string>;
}
interface RawStatGroup {
  id: string;
  entries: RawStat[];
}
interface RawItemGroup {
  entries: { name?: string; type?: string; flags?: { unique?: boolean } }[];
}
interface RawStaticGroup {
  id: string;
  label: string | null;
  entries: { id: string; text: string; image?: string }[];
}

export interface StaticEntry {
  id: string;
  text: string;
  image: string;
  /** Trade group; it is also the poe.ninja type (Currency, Fragments...). */
  group: string;
}

/** Normalizes a modifier text: numbers become "#", without a leading "+". Same for the item and for the site. */
export function normalizeStat(text: string): { key: string; values: number[] } {
  const values: number[] = [];
  const t = text
    .replace(/[+-]?\d+(?:\.\d+)?/g, (m) => {
      values.push(parseFloat(m));
      return '#';
    })
    .replace(/\+#/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return { key: t, values };
}

function normalizeTrade(text: string): string {
  return text.replace(/\+#/g, '#').replace(/\s+/g, ' ').trim().toLowerCase();
}

@Injectable({ providedIn: 'root' })
export class PriceDataService {
  readonly loaded = signal(false);
  private statByKey = new Map<string, Map<string, { id: string; text: string }>>();
  private staticByText = new Map<string, StaticEntry>();
  private staticById = new Map<string, StaticEntry>();
  private optionStats: OptionStat[] = [];
  private uniqueByBase = new Map<string, string[]>();
  private baseTypes = new Set<string>();
  private augmentList: Promise<Augment[]> | null = null;
  private anointData: Promise<AnointData> | undefined;
  private loading: Promise<string | null> | null = null;

  /** Loads once; returns the error message (or null). */
  load(): Promise<string | null> {
    if (this.loaded()) return Promise.resolve(null);
    this.loading ??= this.doLoad().finally(() => (this.loading = null));
    return this.loading;
  }

  private async doLoad(): Promise<string | null> {
    const r = await bridge.price.data();
    if (!r.ok) return r.error;
    for (const g of r.data.stats as RawStatGroup[]) {
      for (const e of g.entries) {
        const key = normalizeTrade(e.text);
        let m = this.statByKey.get(key);
        if (!m) this.statByKey.set(key, (m = new Map()));
        if (!m.has(g.id)) m.set(g.id, { id: e.id, text: e.text });
        if (e.option?.options?.length && e.text.includes('#')) {
          const [pre, post] = e.text.split('#');
          this.optionStats.push({ id: e.id, type: g.id, pre: pre.toLowerCase(), post: (post ?? '').toLowerCase(), options: new Map(e.option.options.map((o) => [o.text.toLowerCase().trim(), o.id])) });
        }
      }
    }
    for (const g of r.data.items as RawItemGroup[]) {
      for (const e of g.entries ?? []) {
        if (e.type) this.baseTypes.add(e.type.toLowerCase());
        if (!e.flags?.unique || !e.name || !e.type) continue;
        const k = e.type.toLowerCase();
        const list = this.uniqueByBase.get(k) ?? [];
        if (!list.includes(e.name)) list.push(e.name);
        this.uniqueByBase.set(k, list);
      }
    }
    for (const g of r.data.static as RawStaticGroup[]) {
      for (const e of g.entries) {
        const entry: StaticEntry = { id: e.id, text: e.text, image: e.image ? 'https://web.poecdn.com' + e.image : '', group: g.id };
        this.staticByText.set(e.text.toLowerCase(), entry);
        this.staticById.set(e.id, entry);
      }
    }
    this.loaded.set(true);
    return null;
  }

  /** Site id for a normalized text, preferring the types in the given order. */
  statId(key: string, types: string[]): { id: string; text: string; type: string } | null {
    // The site has "Has # Charm Slot" in singular; the item has "Has 2 Charm Slots": if not found, tries with each word in singular.
    const words = key.split(' ');
    const tries = [key];
    words.forEach((w, i) => {
      if (w.length > 3 && w.endsWith('s') && !w.includes('#')) tries.push([...words.slice(0, i), w.slice(0, -1), ...words.slice(i + 1)].join(' '));
    });
    for (const k of tries) {
      const m = this.statByKey.get(k);
      if (!m) continue;
      for (const t of types) {
        const hit = m.get(t);
        if (hit) return { ...hit, type: t };
      }
    }
    return null;
  }

  /** Modifier with an option (anoint "Allocates X"): returns the site id and the chosen option. */
  optionStat(line: string, types: string[]): { id: string; type: string; option: number | string } | null {
    const t = line.toLowerCase().replace(/\s*\((?:passive|notable)[^)]*\)\s*$/, '').trim();
    for (const o of this.optionStats) {
      if (!types.includes(o.type) || !t.startsWith(o.pre) || !t.endsWith(o.post)) continue;
      const mid = t.slice(o.pre.length, t.length - o.post.length).trim();
      const hit = o.options.get(mid) ?? o.options.get(t);
      if (hit !== undefined) return { id: o.id, type: o.type, option: hit };
    }
    return null;
  }

  /** The trade site knows this base (any item it sells, even without a category of its own in the app). */
  hasType(base: string): boolean {
    return this.baseTypes.has(base.toLowerCase());
  }

  /** Possible uniques for a base (resolver of unidentified items). */
  uniquesOf(base: string): string[] {
    return this.uniqueByBase.get(base.toLowerCase()) ?? [];
  }

  /** Runes, soul cores and idols (loaded only when the rune editor opens). */
  augments(): Promise<Augment[]> {
    // A failed load is not kept: the next call tries again (otherwise runes stayed unknown until the app restarted).
    this.augmentList ??= fetch('data/augments.json')
      .then((r) => (r.ok ? (r.json() as Promise<Augment[]>) : Promise.reject(new Error(String(r.status)))))
      .catch(() => {
        this.augmentList = null;
        return [];
      });
    return this.augmentList;
  }

  /** Anoints ("Allocates X" → 3 oils in the right order); loaded once, only when an anointed item shows up. */
  anoints(): Promise<AnointData> {
    this.anointData ??= fetch('data/anoints.json')
      .then((r) => (r.ok ? (r.json() as Promise<AnointData>) : Promise.reject(new Error(String(r.status)))))
      .catch(() => {
        this.anointData = undefined;
        return { oils: [], map: {} };
      });
    return this.anointData;
  }

  currency(textOrId: string): StaticEntry | undefined {
    return this.staticByText.get(textOrId.toLowerCase()) ?? this.staticById.get(textOrId);
  }

}

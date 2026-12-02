import { Injectable, signal } from '@angular/core';
import { bridge } from '../bridge';

/** Dados do site de trade (inglês), baixados pelo processo principal e guardados em disco por 12 h. */
interface RawStat {
  id: string;
  text: string;
  type: string;
  /** Modificadores com lista de opções (ex.: "Allocates #" do anoint). */
  option?: { options?: { id: number | string; text: string }[] };
}

/** Runa, núcleo d'alma ou ídolo e o efeito que dá em cada tipo de equipamento (dados do Exiled Exchange 2, MIT). */
/** Óleos (emoções destiladas) de uma unção, pelo índice usado em `map`. */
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
  /** Grupo do trade; é também o tipo do poe.ninja (Currency, Fragments...). */
  group: string;
}

/** Normaliza um texto de modificador: números viram "#", sem "+" na frente. Igual para o item e para o site. */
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

  /** Carrega uma vez; devolve a mensagem de erro (ou null). */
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

  /** Id do site para um texto normalizado, preferindo os tipos na ordem dada. */
  statId(key: string, types: string[]): { id: string; text: string; type: string } | null {
    // O site traz "Has # Charm Slot" no singular; o item traz "Has 2 Charm Slots": sem achar, tenta com cada palavra no singular.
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

  /** Modificador com opção (anoint "Allocates X"): devolve o id do site e a opção escolhida. */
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

  /** O site de trade conhece esta base (qualquer item que ele vende, mesmo sem categoria própria no app). */
  hasType(base: string): boolean {
    return this.baseTypes.has(base.toLowerCase());
  }

  /** Únicos possíveis para uma base (resolver de itens não identificados). */
  uniquesOf(base: string): string[] {
    return this.uniqueByBase.get(base.toLowerCase()) ?? [];
  }

  /** Runas, núcleos d'alma e ídolos (carregado só quando o editor de runas abre). */
  augments(): Promise<Augment[]> {
    this.augmentList ??= fetch('data/augments.json')
      .then((r) => r.json() as Promise<Augment[]>)
      .catch(() => []);
    return this.augmentList;
  }

  /** Unções ("Allocates X" → 3 óleos na ordem certa); carregado uma vez, só quando um item com unção aparece. */
  anoints(): Promise<AnointData> {
    this.anointData ??= fetch('data/anoints.json')
      .then((r) => r.json() as Promise<AnointData>)
      .catch(() => ({ oils: [], map: {} }));
    return this.anointData;
  }

  currency(textOrId: string): StaticEntry | undefined {
    return this.staticByText.get(textOrId.toLowerCase()) ?? this.staticById.get(textOrId);
  }

}

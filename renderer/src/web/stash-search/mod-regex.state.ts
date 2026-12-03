import { Injectable, signal } from '@angular/core';
import type { ModMode, RegexModData } from './mod-regex';

export type ModKind = 'tablet' | 'relic' | 'base';
/** Categories of the Regex tab. */
export type RegexCategory = 'vendor' | 'maps' | ModKind;

/** What the player has chosen in one builder (kept while moving between the Regex categories). */
export interface ModSelection {
  /** Item class of the base builder. */
  cls: string;
  /** Chosen tablet/relic types or item bases (English names). */
  bases: string[];
  /** Armour attribute filter of the base list ('' = all). */
  attr: string;
  rarity: string[];
  /** Chosen stat lines and the minimum of each (0 = any value). */
  mods: Record<string, number>;
  mode: ModMode;
  /** Minimum uses remaining (tablets) or item level (bases); 0 = off. */
  minUses: number;
  minItemLevel: number;
}

export const emptySelection = (cls = 'rings'): ModSelection => ({ cls, bases: [], attr: '', rarity: [], mods: {}, mode: 'any', minUses: 0, minItemLevel: 0 });

/** Selections and data files of the tablet, relic and base builders. */
@Injectable({ providedIn: 'root' })
export class ModRegexState {
  readonly category = signal<RegexCategory>('vendor');
  readonly selections = signal<Record<ModKind, ModSelection>>({ tablet: emptySelection(), relic: emptySelection(), base: emptySelection() });

  private readonly files = signal<Record<string, RegexModData>>({});
  private readonly loading = new Set<string>();
  /** Files that could not be loaded (retried only when the player asks). */
  private readonly errors = signal<ReadonlySet<string>>(new Set());

  patch(kind: ModKind, p: Partial<ModSelection>): void {
    this.selections.update((s) => ({ ...s, [kind]: { ...s[kind], ...p } }));
  }

  /** Data of one file (null while loading). */
  data(id: string): RegexModData | null {
    const hit = this.files()[id];
    if (!hit && !this.errors().has(id) && !this.loading.has(id)) {
      this.loading.add(id);
      // Outside the current reactive context: this method is read inside computed signals.
      queueMicrotask(() => void this.load(id));
    }
    return hit ?? null;
  }

  failed(id: string): boolean {
    return this.errors().has(id);
  }

  retry(id: string): void {
    this.errors.update((e) => new Set([...e].filter((x) => x !== id)));
  }

  private async load(id: string): Promise<void> {
    try {
      const res = await fetch(`data/regex/${id}.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as RegexModData;
      this.files.update((f) => ({ ...f, [id]: data }));
    } catch {
      this.errors.update((e) => new Set([...e, id]));
    } finally {
      this.loading.delete(id);
    }
  }
}

// Shared state of the Guides tab: filters, saved lists, the open guide and chapter.
import { Injectable, computed, inject, signal } from '@angular/core';
import { DataService } from '../background/data.service';
import { I18n } from '../i18n/i18n';
import { type Guide, type GuideCategory, type GuideLevel } from './guide-types';
import { guidesFor } from './guides-index';

export const KEY = 'gde.guides.v1';

export const KEY2 = 'gde.guides.v2';

export interface Seg {
  t: string;
  b: boolean;
}

/** Reader data stored on the device (favorites, read later, history, read). */
export interface Saved {
  fav: string[];
  later: string[];
  recent: string[];
  done: string[];
}

export type View = 'all' | 'fav' | 'later' | 'recent';

@Injectable()
export class GuidesState {
  private game = inject(DataService);
  private i18n = inject(I18n);

  /** Guides in the interface language. */
  readonly all = computed(() => guidesFor(this.i18n.lang()));

  /** Open guide (null = library). */
  readonly openId = signal<string | null>(null);

  readonly chapter = signal(0);

  // Library filters
  readonly query = signal('');

  readonly cat = signal<GuideCategory | 'all'>('all');
  readonly level = signal<GuideLevel | null>(null);
  readonly view = signal<View>('all');
  progress: Record<string, number> = this.loadProgress();
  readonly saved = signal<Saved>(this.loadSaved());
  readonly copiedPattern = signal('');
  readonly guide = computed<Guide | null>(() => this.all().find((g) => g.id === this.openId()) ?? null);

  /** Step 00 ("About") comes before the first chapter and holds the guide header. */
  readonly isAbout = computed(() => this.chapter() < 0);

  private loadProgress(): Record<string, number> {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>;
    } catch {
      return {};
    }
  }

  private loadSaved(): Saved {
    try {
      const v = JSON.parse(localStorage.getItem(KEY2) ?? '{}') as Partial<Saved>;
      const arr = (x: unknown): string[] => (Array.isArray(x) ? x.filter((i): i is string => typeof i === 'string') : []);
      return { fav: arr(v.fav), later: arr(v.later), recent: arr(v.recent), done: arr(v.done) };
    } catch {
      return { fav: [], later: [], recent: [], done: [] };
    }
  }

  go(i: number): void {
    this.chapter.set(i);
    document.querySelector('.guides-body')?.closest('.content')?.scrollTo({ top: 0 });
    const g = this.guide();
    if (g && i === g.chapters.length - 1) {
      this.saved.update((s) => (s.done.includes(g.id) ? s : { ...s, done: [...s.done, g.id] }));
    }
  }

  isFav(id: string): boolean {
    return this.saved().fav.includes(id);
  }

  isLater(id: string): boolean {
    return this.saved().later.includes(id);
  }

  toggle(list: 'fav' | 'later', id: string, ev?: Event): void {
    ev?.stopPropagation();
    this.saved.update((s) => ({ ...s, [list]: s[list].includes(id) ? s[list].filter((i) => i !== id) : [...s[list], id] }));
  }

  /** Splits "text **bold** text" into pieces, without using innerHTML. */
  segs(text: string): Seg[] {
    return this.game.localize(text).split('**').map((t, i) => ({ t, b: i % 2 === 1 }));
  }

  /** Rarity in the game language. */
  rarityLabel(r: string): string {
    return this.game.term('rarity.' + r);
  }

  /** Item/currency name in the game language (English, or official PoE2DB Portuguese). */
  gn(name: string): string {
    return this.game.gameName(name);
  }

  /** Swaps game names mentioned in the text for the game language (only acts in Portuguese mode). */
  loc(text: string): string {
    return this.game.localize(text);
  }
}

import { Injectable, signal } from '@angular/core';
import { bridge } from '../background/bridge';
import { buildDicts, buildNameMap, buildStatMap, buildStatTexts, isPtItemText, translateItemText, type PtDicts } from '../../parser/item-lang';
import { buildGameDicts, type GameDicts } from '../../parser/item-lang-game';

/**
 * Items copied on a Portuguese client are turned into English text before being read (item info, maps, price).
 * The dictionaries (trade site modifiers in Portuguese and English, poe2db names) only load the first time
 * a Portuguese item shows up.
 */
@Injectable({ providedIn: 'root' })
export class ItemLangService {
  /** Changes when the dictionaries are ready (makes the already open item be read again). */
  readonly ready = signal(false);
  private dicts: PtDicts | null = null;
  private game: GameDicts | null = null;
  private loading: Promise<string | null> | null = null;

  /** Loads once; returns the error message (or null). */
  load(): Promise<string | null> {
    if (this.dicts) return Promise.resolve(null);
    this.loading ??= this.doLoad().finally(() => (this.loading = null));
    return this.loading;
  }

  private async doLoad(): Promise<string | null> {
    const [en, pt, names] = await Promise.all([
      bridge.price.data(),
      bridge.price.statsPt(),
      fetch('data/names-pt.json')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ]);
    if (!en.ok) return en.error;
    if (!pt.ok) return pt.error;
    // The names come with the app: if they are missing, item and base names would silently stay untranslated.
    if (!names || typeof names !== 'object') return 'names-pt.json';
    const tradeNames = buildNameMap(en.data.items as never, pt.data.items as never, en.data.static as never, pt.data.static as never);
    this.dicts = { ...buildDicts(names, buildStatMap(pt.data.stats as never, en.data.stats as never), tradeNames), byId: buildStatTexts(pt.data.stats as never, en.data.stats as never) };
    this.ready.set(true);
    return null;
  }

  isPt(raw: string): boolean {
    return isPtItemText(raw);
  }

  /** English → Portuguese lists to show game text in Portuguese (null until the dictionaries load). */
  gameDicts(): GameDicts | null {
    if (!this.dicts) return null;
    return (this.game ??= buildGameDicts(this.dicts));
  }

  /** English text; if the text is not Portuguese, or the dictionaries have not loaded yet, returns it as it came. */
  translate(raw: string): string {
    this.ready(); // whoever reads this inside a computed reads again when the dictionaries arrive
    return this.dicts && isPtItemText(raw) ? translateItemText(raw, this.dicts) : raw;
  }
}

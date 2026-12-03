import { Injectable, computed, inject, signal } from '@angular/core';
import { I18n } from '../i18n/i18n';

export type BuildPurpose = 'league-start' | 'endgame';
export type ContentLang = 'pt-BR' | 'en';
export type BuildStatus = 'current' | 'waiting' | 'old';

export interface BuildCreator {
  id: string;
  name: string;
  youtube: string;
  twitch: string;
  mobalytics: string;
  maxroll: string;
}

export type BuildLinkType = 'mobalytics' | 'maxroll' | 'video' | 'pob';

/** A creator guide/link for the build (e.g. "Leveling guide" on Mobalytics). */
export interface BuildLink {
  type: BuildLinkType;
  label: string;
  labelEn?: string;
  url: string;
}

export interface BuildEntry {
  id: string;
  name: string;
  /** Class and ascendancy: official names in English (as in game). */
  class: string;
  ascendancy: string;
  skill: string;
  summary: string;
  /** Summary in English (used with the English interface). */
  summaryEn?: string;
  purposes: BuildPurpose[];
  /** Languages of the creator's guides for this build. */
  languages: ContentLang[];
  creator: string;
  /** Image in renderer/public/ (e.g. builds/ice-shot.webp). Empty = default art. */
  image: string;
  /** Optional: they only show when filled in. */
  status?: BuildStatus;
  league?: string;
  playstyle?: string;
  damage?: string;
  investment?: string;
  difficulty?: string;
  difficultyEn?: string;
  links: BuildLink[];
}

interface Catalog {
  creators: BuildCreator[];
  builds: BuildEntry[];
}

const KEY = 'gde.builds.v1';

const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max) : '');
/** Accepts only https addresses (the app only opens those) of a reasonable size. */
const url = (v: unknown): string => {
  const s = str(v, 400);
  return /^https:\/\/[^\s]+$/.test(s) ? s : '';
};
const list = <T extends string>(v: unknown, allowed: readonly T[]): T[] => (Array.isArray(v) ? v.filter((x): x is T => allowed.includes(x as T)) : []);

/** Checks and cleans the catalog (a file of the app itself; the check protects against typos). */
function parse(raw: unknown): Catalog {
  const r = (raw ?? {}) as { creators?: unknown[]; builds?: unknown[] };
  const creators: BuildCreator[] = (Array.isArray(r.creators) ? r.creators : []).map((c) => {
    const o = (c ?? {}) as Record<string, unknown>;
    return { id: str(o['id'], 40), name: str(o['name'], 60), youtube: url(o['youtube']), twitch: url(o['twitch']), mobalytics: url(o['mobalytics']), maxroll: url(o['maxroll']) };
  });
  const builds: BuildEntry[] = (Array.isArray(r.builds) ? r.builds : [])
    .map((b) => {
      const o = (b ?? {}) as Record<string, unknown>;
      const links: BuildLink[] = (Array.isArray(o['links']) ? o['links'] : [])
        .map((l) => {
          const x = (l ?? {}) as Record<string, unknown>;
          const type = x['type'];
          return { type: type as BuildLinkType, label: str(x['label'], 60), labelEn: str(x['labelEn'], 60) || undefined, url: url(x['url']) };
        })
        .filter((l) => ['mobalytics', 'maxroll', 'video', 'pob'].includes(l.type) && l.url)
        .slice(0, 8);
      const status = o['status'];
      const image = str(o['image'], 120);
      return {
        id: str(o['id'], 60),
        name: str(o['name'], 80),
        class: str(o['class'], 40),
        ascendancy: str(o['ascendancy'], 60),
        skill: str(o['skill'], 80),
        summary: str(o['summary'], 240),
        summaryEn: str(o['summaryEn'], 240) || undefined,
        purposes: list(o['purposes'], ['league-start', 'endgame'] as const),
        languages: list(o['languages'], ['pt-BR', 'en'] as const),
        creator: str(o['creator'], 40),
        // Images only from inside the app (relative path), never from an external address.
        image: /^[\w\-./]+$/.test(image) && !image.includes('..') ? image : '',
        status: status === 'current' || status === 'waiting' || status === 'old' ? status : undefined,
        league: str(o['league'], 60) || undefined,
        playstyle: str(o['playstyle'], 60) || undefined,
        damage: str(o['damage'], 60) || undefined,
        investment: str(o['investment'], 60) || undefined,
        difficulty: str(o['difficulty'], 60) || undefined,
        difficultyEn: str(o['difficultyEn'], 60) || undefined,
        links,
      } satisfies BuildEntry;
    })
    .filter((b) => b.id && b.name);
  return { creators, builds };
}

/**
 * Catalog of creator builds (renderer/public/data/builds.json, bundled with the app) and the player's favorites
 * (stored only on this computer). The app does not make builds: it only shows them and links to the creator's content.
 */
@Injectable({ providedIn: 'root' })
export class BuildsService {
  private readonly catalog = signal<Catalog>({ creators: [], builds: [] });
  readonly loaded = signal(false);
  private readonly i18n = inject(I18n);
  /** Catalog in the interface language: with English, summary, difficulty and link labels come from the *En fields. */
  readonly builds = computed(() => {
    const list = this.catalog().builds;
    if (this.i18n.lang() !== 'en') return list;
    return list.map((b) => ({ ...b, summary: b.summaryEn ?? b.summary, difficulty: b.difficultyEn ?? b.difficulty, links: b.links.map((l) => ({ ...l, label: l.labelEn ?? l.label })) }));
  });
  readonly favs = signal<string[]>(this.loadFavs());

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const res = await fetch('data/builds.json');
      this.catalog.set(parse(await res.json()));
    } catch {
      this.catalog.set({ creators: [], builds: [] });
    }
    this.loaded.set(true);
  }

  creator(id: string): BuildCreator | undefined {
    return this.catalog().creators.find((c) => c.id === id);
  }

  isFav(id: string): boolean {
    return this.favs().includes(id);
  }

  toggleFav(id: string): void {
    this.favs.update((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
    try {
      localStorage.setItem(KEY, JSON.stringify(this.favs()));
    } catch {
      /* no space left */
    }
  }

  private loadFavs(): string[] {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
      return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }
}

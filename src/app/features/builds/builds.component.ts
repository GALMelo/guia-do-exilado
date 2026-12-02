import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { bridge } from '../../core/bridge';
import { TWITCH_PATH, YOUTUBE_PATH } from '../../shared/brand-paths';
import { BuildsService, type BuildEntry, type BuildPurpose, type ContentLang } from './builds.service';
import { DataService } from '../../core/data.service';
import { TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';

/** Lowercase and without accents, for the search. */
const norm = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Icon of each class (approximate, just to help spot it at a glance). */
const CLASS_ICON: Record<string, string> = {
  Ranger: 'target',
  Warrior: 'swords',
  Witch: 'spark',
  Sorceress: 'bolt',
  Mercenary: 'shield',
  Monk: 'dumbbell',
  Huntress: 'hood',
  Druid: 'drop',
};

/**
 * Builds tab: library of content creator builds (search, class, ascendancy, purpose, language and favorites) and a
 * details page with the creator's links. Does not teach how to make the build: takes the player to the content of whoever made it.
 */
@Component({
  selector: 'app-builds',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './builds.component.html',
  styleUrl: './builds.component.scss',
})
export class BuildsComponent {
  protected readonly svc = inject(BuildsService);
  private readonly game = inject(DataService);
  protected readonly twitchPath = TWITCH_PATH;
  protected readonly youtubePath = YOUTUBE_PATH;

  /** Class or ascendancy in the game language. */
  protected gn(name: string | undefined): string {
    return name ? this.game.gameName(name, 'classes') : '';
  }

  /** Free text with the game terms in the game language. */
  protected loc(text: string | undefined): string {
    return this.game.localize(text ?? '');
  }

  protected readonly query = signal('');
  protected readonly cls = signal('');
  protected readonly asc = signal('');
  protected readonly purpose = signal<BuildPurpose | ''>('');
  protected readonly lang = signal<ContentLang | ''>('');
  /** Opens straight on favorites if the player has any. */
  protected readonly onlyFavs = signal(this.svc.favs().length > 0);
  protected readonly openId = signal<string | null>(null);

  protected readonly purposes: BuildPurpose[] = ['league-start', 'endgame'];
  protected readonly langs: ContentLang[] = ['pt-BR', 'en'];

  /** Classes that exist in the catalog (no empty chips). */
  protected readonly classes = computed(() => [...new Set(this.svc.builds().map((b) => b.class))].sort());
  /** Ascendancies of the chosen class; only shown when there is more than one. */
  protected readonly ascendancies = computed(() => {
    const c = this.cls();
    if (!c) return [];
    const list = [...new Set(this.svc.builds().filter((b) => b.class === c).map((b) => b.ascendancy).filter(Boolean))].sort();
    return list.length > 1 ? list : [];
  });

  protected readonly filtered = computed<BuildEntry[]>(() => {
    const words = norm(this.query().trim()).split(/\s+/).filter(Boolean);
    const favs = this.svc.favs();
    return this.svc.builds().filter((b) => {
      if (this.onlyFavs() && !favs.includes(b.id)) return false;
      if (this.cls() && b.class !== this.cls()) return false;
      if (this.asc() && b.ascendancy !== this.asc()) return false;
      if (this.purpose() && !b.purposes.includes(this.purpose() as BuildPurpose)) return false;
      if (this.lang() && !b.languages.includes(this.lang() as ContentLang)) return false;
      const text = norm([b.name, b.class, b.ascendancy, b.skill, b.summary, this.svc.creator(b.creator)?.name ?? ''].join(' '));
      return words.every((w) => text.includes(w));
    });
  });

  protected readonly hasFilter = computed(() => !!(this.query().trim() || this.cls() || this.asc() || this.purpose() || this.lang() || this.onlyFavs()));
  protected readonly build = computed(() => this.svc.builds().find((b) => b.id === this.openId()) ?? null);

  protected classIcon(c: string): string {
    return CLASS_ICON[c] ?? 'swords';
  }

  /** Favorites, All and each class are a single choice: clicking one switches the other. */
  protected showFavs(): void {
    this.onlyFavs.set(!this.onlyFavs());
    this.cls.set('');
    this.asc.set('');
  }

  protected setClass(c: string): void {
    this.onlyFavs.set(false);
    this.cls.set(c && this.cls() === c ? '' : c);
    this.asc.set('');
  }

  protected clear(): void {
    this.query.set('');
    this.cls.set('');
    this.asc.set('');
    this.purpose.set('');
    this.lang.set('');
    this.onlyFavs.set(false);
  }

  protected open(b: BuildEntry): void {
    this.openId.set(b.id);
    document.querySelector('.builds-body')?.closest('.content')?.scrollTo({ top: 0 });
  }

  protected back(): void {
    this.openId.set(null);
  }

  protected link(u: string, ev?: Event): void {
    ev?.stopPropagation();
    if (u) void bridge.files.openExternal(u);
  }

  protected fav(id: string, ev?: Event): void {
    ev?.stopPropagation();
    this.svc.toggleFav(id);
  }
}

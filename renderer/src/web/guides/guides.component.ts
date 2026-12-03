// Guides tab: the library or the open guide. Shared state lives in guides.state.ts.
import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { TPipe } from '../i18n/i18n';
import { IconComponent } from '../ui/icon.component';
import { GuideCardComponent } from './guide-card.component';
import { GuideChapterComponent } from './guide-chapter.component';
import { GuideFiltersComponent } from './guide-filters.component';
import { GuideIconsService } from './guide-icons.service';
import { GuideTocComponent } from './guide-toc.component';
import { type Guide, type GuideBlock } from './guide-types';
import { GuidesState, KEY, KEY2 } from './guides.state';

/** Lowercase and without accents, for the search. */
const norm = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function blockText(b: GuideBlock): string {
  switch (b.t) {
    case 'p':
    case 'callout':
      return b.text;
    case 'rarity':
    case 'cur':
      return b.items.map((i) => i.name + ' ' + i.desc).join(' ');
    case 'flow':
      return b.note + ' ' + b.curName;
    case 'table':
      return [...b.head, ...b.rows.flat()].join(' ');
    case 'goto':
      return b.label;
    case 'code':
      return b.label + ' ' + b.pattern + ' ' + (b.note ?? '');
    case 'image':
      return b.alt + ' ' + (b.caption ?? '');
    default:
      return '';
  }
}

/**
 * Guides tab: library (search, categories, difficulty, favorites, read later, history) and reader with
 * chapters. The content lives in content/guides. Currency icons come from poe.ninja; without network, the guide works without them.
 */
@Component({
  selector: 'app-guides',
  imports: [TPipe, IconComponent, GuideFiltersComponent, GuideCardComponent, GuideTocComponent, GuideChapterComponent],
  providers: [GuidesState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './guides.component.html',
  styleUrls: ['./shared.scss', './guides.component.scss'],
})
export class GuidesComponent {
  protected icons = inject(GuideIconsService);
  protected readonly state = inject(GuidesState);

  /** Searchable text of each guide (title, description, chapters and content), without accents. */
  private readonly index = computed(
    () =>
      new Map<string, string>(
        this.state.all().map((g) => [
          g.id,
          norm([g.title, g.desc, ...(g.about ?? []).map(blockText), ...g.chapters.map((c) => [c.title, c.intro ?? '', ...c.blocks.map(blockText)].join(' '))].join(' ')),
        ]),
      ),
  );

  protected readonly filtered = computed<Guide[]>(() => {
    const words = norm(this.state.query().trim()).split(/\s+/).filter(Boolean);
    const cat = this.state.cat();
    const lvl = this.state.level();
    const view = this.state.view();
    const s = this.state.saved();
    const idx = this.index();
    const list = this.state.all().filter((g) => {
      if (cat !== 'all' && g.category !== cat) return false;
      if (lvl && g.level !== lvl) return false;
      if (view === 'fav' && !s.fav.includes(g.id)) return false;
      if (view === 'later' && !s.later.includes(g.id)) return false;
      if (view === 'recent' && !s.recent.includes(g.id)) return false;
      const text = idx.get(g.id) ?? '';
      return words.every((w) => text.includes(w));
    });
    return view === 'recent' ? [...list].sort((a, b) => s.recent.indexOf(a.id) - s.recent.indexOf(b.id)) : list;
  });

  constructor() {
    this.icons.load();
    effect(() => {
      const g = this.state.openId();
      // Step 00 is not saved, so visiting it does not lose the chapter you stopped at
      if (g && this.state.chapter() >= 0) {
        this.state.progress[g] = this.state.chapter();
        try {
          localStorage.setItem(KEY, JSON.stringify(this.state.progress));
        } catch {
          /* no space left */
        }
      }
    });
    effect(() => {
      const v = this.state.saved();
      try {
        localStorage.setItem(KEY2, JSON.stringify(v));
      } catch {
        /* no space left */
      }
    });
  }

  protected back(): void {
    this.state.openId.set(null);
  }
}

import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal } from '@angular/core';
import { bridge, type QuickRegexItem } from '../../core/bridge';
import { ConfigService } from '../../core/config.service';
import { TPipe } from '../../core/i18n/i18n';
import { IconComponent } from '../../shared/icon.component';

/**
 * Quick regex menu (game overlay): appears when the key (F6) is pressed, next to the mouse, and shows the
 * favorite searches; pick with the mouse, arrows + Enter or numbers 1–9. Same look as the macro menu.
 */
@Component({
  selector: 'app-quick-regex',
  imports: [TPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['../../shared/overlay-menu.scss'],
  styles: ':host { display: block; padding: 4px; user-select: none; }',
  templateUrl: './quick-regex.component.html',
})
export class QuickRegexComponent implements AfterViewInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>);
  private cfg = inject(ConfigService);

  protected readonly items = signal<QuickRegexItem[]>([]);
  protected readonly sel = signal(0);
  /** Search with more than one variation: chooses which one to copy. */
  protected readonly sub = signal<QuickRegexItem | null>(null);
  protected readonly key = computed(() => this.cfg.config().hotkeys.regexMenu || '');
  private subs: (() => void)[] = [];
  private ro: ResizeObserver | null = null;

  constructor() {
    document.body.classList.add('hud-mode');
    this.subs.push(
      bridge.regex.onShow((p) => {
        this.items.set(p.items);
        this.sub.set(null);
        const last = p.last ? p.items.findIndex((x) => x.id === p.last) : -1;
        this.sel.set(last >= 0 ? last : 0);
      }),
      bridge.regex.onKey((k) => this.onKey(k)),
    );
  }

  ngAfterViewInit(): void {
    const el = this.host.nativeElement as HTMLElement;
    this.ro = new ResizeObserver(() => {
      const menu = el.querySelector('.menu') as HTMLElement | null;
      if (menu) bridge.regex.size(Math.ceil(menu.getBoundingClientRect().height) + 8);
    });
    this.ro.observe(el);
  }

  ngOnDestroy(): void {
    this.subs.forEach((u) => u());
    this.ro?.disconnect();
  }

  /** On-screen list: the searches or, in the submenu, the variations of the chosen search. */
  protected rows = computed(() => {
    const s = this.sub();
    return s ? s.variants.map((v, i) => ({ id: s.id + ':' + i, name: v, variant: i })) : this.items().map((it, i) => ({ id: it.id, name: it.name, variant: i }));
  });

  protected onKey(k: string): void {
    const n = this.rows().length;
    if (!n) return;
    if (k === 'Up') this.sel.update((i) => (i - 1 + n) % n);
    else if (k === 'Down') this.sel.update((i) => (i + 1) % n);
    else if (k === 'Return') this.choose(this.sel());
    else if (/^[1-9]$/.test(k) && Number(k) <= n) this.choose(Number(k) - 1);
  }

  protected choose(i: number): void {
    const s = this.sub();
    if (s) {
      bridge.regex.pick(s.id, i);
      return;
    }
    const it = this.items()[i];
    if (!it) return;
    if (it.variants.length > 1) {
      this.sub.set(it);
      this.sel.set(0);
    } else bridge.regex.pick(it.id, 0);
  }

  /** Icon by a word of the search name (boots, resistances, life...). */
  protected icon(name: string): string {
    const n = name.toLowerCase();
    if (/bota|boot|moviment|movement|speed/.test(n)) return 'steps';
    if (/resist|armou?r|armadura|escudo|shield|defes/.test(n)) return 'shield';
    if (/vida|life|heart/.test(n)) return 'heart';
    if (/mana|spirit|esp[ií]rito/.test(n)) return 'drop';
    if (/gema|gem|n[ií]vel|level|skill|habilidade/.test(n)) return 'spark';
    if (/arma|weapon|bow|arco|besta|crossbow|sword|espada|dano|damage/.test(n)) return 'sword';
    return 'bookmark';
  }

  protected short(text: string): string {
    return text.length > 40 ? text.slice(0, 39) + '…' : text;
  }
}

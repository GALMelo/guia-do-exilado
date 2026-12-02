import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, inject, signal } from '@angular/core';
import { bridge } from '../../core/bridge';
import { I18n, TPipe } from '../../core/i18n/i18n';
import type { HudSnapshot } from '../../core/models';
import { IconComponent } from '../../shared/icon.component';
import { GuideTextComponent, RewardLineComponent } from '../../shared/guide-text.component';

/** Verb at the start of a step title, the name to highlight and the rest, in each interface language. */
const TITLE_PT = /^(Derrote|Abra o portão e derrote|Complete os rituais e derrote|Atravesse|Viaje para|Navegue para|Siga para|Entre n[oa]s?|Suba até|Conclua)\s+(.+?)(\s+(?:e |em |até ).*)?$/;
const TITLE_EN = /^(Defeat|Open the gate and defeat|Complete the rituals and defeat|Cross to|Cross|Travel to|Sail to|Head to|Enter the|Climb to|Complete)\s+(.+?)(\s+(?:and |to |in (?!the )).*)?$/;

/**
 * Compact HUD overlay: transparent window, always on top and click-through.
 * Only the buttons and the drag handle capture the mouse (released when the cursor hovers them).
 * Keeps no state: only shows the snapshot sent by the main window.
 */
@Component({
  selector: 'app-hud',
  imports: [TPipe, IconComponent, RewardLineComponent, GuideTextComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './hud.component.html',
  styleUrl: './hud.component.scss',
})
export class HudComponent implements AfterViewInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>);
  private ro: ResizeObserver | null = null;
  private rectsRaf = 0;
  protected i18n = inject(I18n);
  protected readonly snap = signal<HudSnapshot | null>(null);
  protected readonly dragging = signal(false);
  private subs: (() => void)[] = [];

  constructor() {
    document.body.classList.add('hud-mode');
    // Loaded by OBS (live HUD): no drag handle and no close button.
    if ((window as unknown as { GDE_OBS?: boolean }).GDE_OBS) document.body.classList.add('obs-live');
    this.subs.push(bridge.hud.onState((s) => this.snap.set(s)));
    bridge.hud.ready();
    effect(() => {
      this.snap();
      this.scheduleRects();
    });
  }

  ngAfterViewInit(): void {
    this.ro = new ResizeObserver(() => this.scheduleRects());
    this.ro.observe(this.host.nativeElement);
  }

  /** Tells the main process where the buttons are (the rest of the HUD lets clicks through). */
  private scheduleRects(): void {
    cancelAnimationFrame(this.rectsRaf);
    this.rectsRaf = requestAnimationFrame(() => {
      const els = (this.host.nativeElement as HTMLElement).querySelectorAll('.grip, .hclose, .chev, button.route');
      const rects = Array.from(els).map((e) => {
        const r = e.getBoundingClientRect();
        return { x: r.left, y: r.top, w: r.width, h: r.height };
      });
      bridge.hud.setRects(rects);
    });
  }

  ngOnDestroy(): void {
    this.subs.forEach((u) => u());
    this.ro?.disconnect();
    cancelAnimationFrame(this.rectsRaf);
  }

  protected cmd(type: 'prev' | 'next' | 'openRoute' | 'close'): void {
    bridge.hud.command({ type });
  }

  protected dragStart(ev: PointerEvent): void {
    if (ev.button !== 0) return;
    (ev.target as HTMLElement).setPointerCapture(ev.pointerId);
    this.dragging.set(true);
    bridge.hud.dragStart();
  }

  protected dragEnd(ev: PointerEvent): void {
    if (!this.dragging()) return;
    (ev.target as HTMLElement).releasePointerCapture?.(ev.pointerId);
    this.dragging.set(false);
    bridge.hud.dragEnd();
  }

  /** Highlights the boss/target name ("Defeat X", "Cross X"...) in orange, like Exile-UI. */
  protected titleParts(title: string): { pre: string; hl: string; post: string } {
    const m = TITLE_PT.exec(title) ?? TITLE_EN.exec(title);
    return m ? { pre: m[1] + ' ', hl: m[2], post: m[3] ?? '' } : { pre: title, hl: '', post: '' };
  }

  protected kindIcon(kind: string | undefined): string {
    return kind === 'boss' ? 'skull' : kind === 'travel' ? 'route' : kind === 'optional' ? 'plus' : 'diamond';
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { DataService } from '../background/data.service';
import type { RewardItem } from '../background/models';
import { GameIconComponent } from './game-icon.component';

const KEYWORDS: [RegExp, string][] = [
  [/^waypoints?$/i, 'waypoint'],
  [/^portal$/i, 'portal'],
  [/^checkpoints?$/i, 'checkpoint'],
  [/^(entrada|entrance)$/i, 'entrance'],
  [/^arena$/i, 'arena'],
  // Quest NPCs (the minimap icon helps find who to look for)
  [/^(Renly|Una|Leitis|Finn|Zarka|Asala|Alva|Oswald|Dannig|Servi|Shambrin|Halani|Sekhema|Rhodri|Tujen|Hilda|Doryani)$/, 'npc'],
];

/** Guide text with icons before keywords (waypoint, portal, checkpoint). */
@Component({
  selector: 'app-guide-text',
  imports: [GameIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@for (p of parts(); track $index) {@if (p.icon) {<app-game-icon [name]="p.icon" [size]="iconSize()" class="gi" />}<span>{{ p.text }}</span>}`,
  styles: ':host{display:inline} .gi{margin:0 3px 0 1px}',
})
export class GuideTextComponent {
  readonly text = input('');
  readonly iconSize = input(16);
  private data = inject(DataService);
  protected readonly parts = computed(() =>
    this.data
      .localize(this.text())
      .split(/(\s+)/)
      .map((w) => {
        const clean = w.replace(/[.,:;!?)]+$/, '');
        const icon = KEYWORDS.find(([re]) => re.test(clean))?.[1];
        return { text: w, icon };
      }),
  );
}

/** Reward line: "Renly:" + items with icon. */
@Component({
  selector: 'app-reward-line',
  imports: [GameIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (from()) {<app-game-icon name="npc" [size]="iconSize()" class="gi" /><span class="from">{{ from() }}:</span>}@for (it of items(); track $index) {<span class="it" [title]="it.label"><app-game-icon [name]="it.icon" [size]="iconSize()" class="gi" />@if (!compact()) {{{ it.label }}} @else if (qty(it.label)) {{{ qty(it.label) }}}</span>}`,
  styles: `:host{display:inline-flex;flex-wrap:wrap;align-items:center;gap:2px 10px}
    .gi{margin-right:4px} .from{color:#ffd76a;font-weight:600;margin-right:2px} .it{display:inline-flex;align-items:center;white-space:nowrap}`,
})
export class RewardLineComponent {
  readonly from = input<string | undefined>();
  readonly items = input<RewardItem[]>([]);
  readonly iconSize = input(16);
  /** Icons only (the name shows on hover): for the HUD. */
  readonly compact = input(false);
  protected qty(label: string): string {
    return /^\d+/.exec(label)?.[0] ?? '';
  }
}

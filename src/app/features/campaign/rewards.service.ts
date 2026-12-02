import { Injectable, computed, inject, signal } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { DataService, type CampaignBonus } from '../../core/data.service';
import type { FlatStep, GuideOptional, QuestReward, RewardItem } from '../../core/models';

/** Icon for each type of reward item (see shared/game-icon.component.ts). */
const ICONS: [RegExp, string][] = [
  [/support gem/i, 'gem-support'],
  [/spirit gem/i, 'gem-spirit'],
  [/skill gem|uncut/i, 'gem-skill'],
  [/gold/i, 'gold'],
  [/book|tome|scroll/i, 'book'],
  [/passive/i, 'passive'],
  [/resistance|maximum (life|mana|spirit)|spirit$|attributes?$/i, 'passive'], // permanent boss bonuses
  [/charm/i, 'charm'],
  [/rune/i, 'rune'],
  [/^ring$|ring$/i, 'ring'],
  [/amulet/i, 'amulet'],
  [/orb/i, 'orb'],
  [/waystone/i, 'waystone'],
  [/flask/i, 'flask'], // a common flask is not important (only permanent potions/tonics)
  [/potion|draught/i, 'potion'],
  [/tattoo|lesson/i, 'relic'],
  [/weapon/i, 'tool'],
  [/spikes|verisium|charter|horn/i, 'tool'],
];

/**
 * Rewards that matter in the campaign (the rest, such as gold, is left out):
 * gems (skill, support, spirit), passive points/books and permanent bonuses
 * (potions/tonics and tattoos that give permanent attributes, life or resistance).
 */
const IMPORTANT = new Set(['gem-skill', 'gem-support', 'gem-spirit', 'book', 'passive', 'potion', 'relic']);

/** Quest reward items already covered by a permanent bonus of each type (not listed twice on the same step). */
const COVERED: Partial<Record<CampaignBonus['cat'], RegExp>> = {
  resist: /Resistance/i,
  spirit: /^\+\d+ Spirit$/i,
  vitals: /Maximum (Life|Mana)/i,
  passive: /Passive|Book of Speciali[sz]ation/i,
  choice: /Venom Draught/i,
};

export type RewardStatus = 'all' | 'behind' | 'ahead';

@Injectable({ providedIn: 'root' })
export class RewardsService {
  private data = inject(DataService);
  private i18n = inject(I18n);

  /** What the player chose in the Rewards list (kept while moving between tabs, not saved). */
  readonly list = {
    query: signal(''),
    act: signal(0),
    status: signal<RewardStatus>('all'),
    open: signal<ReadonlySet<number>>(new Set()),
    closed: signal<ReadonlySet<number>>(new Set()),
  };

  /** "100 Gold, Uncut Skill Gem Level 5" → items with icon and name in the chosen language. */
  parse(items: string, onlyImportant = false): RewardItem[] {
    return items
      .split(',')
      .map((p) => p.trim())
      .filter((p) => p && !/\[(DNT|UNUSED)/i.test(p) && !/respec/i.test(p))
      .map((part) => {
        const qty = /^(\d+)\s+/.exec(part)?.[1] ?? /\bx(\d+)\b/i.exec(part)?.[1];
        const level = /Level (\d+)/i.exec(part)?.[1];
        const tier = /Tier (\d+)/i.exec(part)?.[1];
        const name = part
          .replace(/\(Level \d+\)|Level \d+|\(Tier \d+\)|\bx\d+\b/gi, '')
          .replace(/^\d+\s+/, '')
          .trim();
        const icon = ICONS.find(([re]) => re.test(name))?.[1] ?? 'relic';
        const pt = this.i18n.lang() !== 'en';
        let label = this.data.gameName(name, 'items');
        if (level) label += pt ? ` · nv. ${level}` : ` · lv. ${level}`;
        if (tier) label += ` · T${tier}`;
        if (qty) label = `${qty} ${label}`;
        return { icon, label, title: part };
      })
      .filter((it) => !onlyImportant || IMPORTANT.has(it.icon));
  }

  /** Quest reward: only the important items (disappears when none is left). */
  forReward(r: QuestReward): { from?: string; items: RewardItem[] } {
    return { from: r.from, items: this.parse(r.items, true) };
  }

  /**
   * Step that shows each permanent bonus: the one in its area; otherwise the one that has the area as an optional,
   * or leads to it. Bonuses without any of these (or `atEnd`) stay on the last step of the act.
   * `doneId` is the step that has to be left behind to count it as collected: for optional areas it is the last
   * one of the act, since the player may skip them on the step that shows them.
   */
  private readonly bonusSteps = computed(() => {
    const all = this.data.allSteps();
    return this.data.bonuses().map((b) => {
      const act = all.filter((s) => s.act === b.act);
      const last = act[act.length - 1];
      const own = b.atEnd ? undefined : act.find((s) => s.area === b.area);
      const side = b.atEnd || own ? undefined : act.find((s) => s.optionals?.some((o) => typeof o !== 'string' && o.area === b.area));
      const found = own ?? side ?? (b.atEnd ? undefined : act.find((s) => s.target === b.area));
      const stepId = (found ?? last)?.id ?? '';
      return { b, stepId, doneId: side ? (last?.id ?? '') : stepId };
    });
  });

  /** Step that shows the bonus and step after which it counts as collected. */
  stepsOfBonus(b: CampaignBonus): { stepId: string; doneId: string } {
    return this.bonusSteps().find((x) => x.b === b) ?? { stepId: '', doneId: '' };
  }

  /** Permanent bonuses that can be obtained on this step. */
  bonusesOf(step: FlatStep): CampaignBonus[] {
    return this.bonusSteps()
      .filter((x) => x.stepId === step.id)
      .map((x) => x.b);
  }

  /** Where the bonus is, only when it is not the place already on screen (optional areas, side rooms). */
  bonusPlace(b: CampaignBonus, shownArea: string): string {
    const plain = (name: string) => name.replace(/^The /i, '').toLowerCase();
    const where = this.data.localize(b.where);
    return plain(where) === plain(shownArea) ? '' : where;
  }

  /** Important quest rewards of the step, without what the permanent bonuses already show. */
  forStep(step: FlatStep): { from?: string; items: RewardItem[] }[] {
    const bonuses = this.bonusesOf(step);
    return (step.rewards ?? []).map((r) => this.withoutBonuses(this.forReward(r), bonuses)).filter((r) => r.items.length);
  }

  /** Optional of a step, without the items its permanent bonuses already show. */
  optionalOf(step: FlatStep, o: GuideOptional): { text: string; reward: RewardItem[] } {
    const info = this.optional(o);
    return { text: info.text, reward: this.withoutBonuses({ items: info.reward }, this.bonusesOf(step)).items };
  }

  withoutBonuses<T extends { items: RewardItem[] }>(reward: T, bonuses: CampaignBonus[]): T {
    return { ...reward, items: reward.items.filter((it) => !bonuses.some((b) => COVERED[b.cat]?.test(it.title ?? ''))) };
  }

  /** Optional in the chosen language, with the items it gives. */
  optional(o: GuideOptional): { text: string; reward: RewardItem[] } {
    if (typeof o === 'string') return { text: this.data.localize(o), reward: [] };
    const text = this.data.localize(this.i18n.lang() === 'en' ? (o.en ?? o.text) : o.text);
    const items = [...(o.items ? this.parse(o.items, true) : []), ...(o.reward ? this.parse(o.reward.items, true) : [])];
    return { text, reward: items };
  }
}

import { Injectable, inject } from '@angular/core';
import { I18n } from '../../core/i18n/i18n';
import { DataService } from '../../core/data.service';
import type { GuideOptional, QuestReward, RewardItem } from '../../core/models';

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

@Injectable({ providedIn: 'root' })
export class RewardsService {
  private data = inject(DataService);
  private i18n = inject(I18n);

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

  /** Optional in the chosen language, with the items it gives. */
  optional(o: GuideOptional): { text: string; reward: RewardItem[] } {
    if (typeof o === 'string') return { text: this.data.localize(o), reward: [] };
    const text = this.data.namesMode() === 'en' || this.i18n.lang() === 'en' ? (o.en ?? o.text) : this.data.localize(o.text);
    const items = [...(o.items ? this.parse(o.items, true) : []), ...(o.reward ? this.parse(o.reward.items, true) : [])];
    return { text, reward: items };
  }
}

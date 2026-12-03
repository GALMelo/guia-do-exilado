// Items sold on the exchange market (currencies, essences, uncut and lineage gems). Returns null for the others.
import type { PricePlan } from './interfaces';
import type { ParsedItem } from '../../../parser/item-parser';
import type { PriceDataService } from '../trade/price-data.service';

export function createExchangePlan(item: ParsedItem, data: PriceDataService, base: PricePlan): PricePlan | null {
  const rarity = item.rarity;
  const prop = (label: string) => item.properties.find((p) => p.label === label)?.value;
  const stack = /^(\d+)/.exec(prop('Stack Size') ?? '')?.[1];

  // Uncut gems: the exchange market has one entry per level ("Uncut Skill Gem (Level 5)").
  const uncut = /^Uncut (Skill|Support|Spirit) Gem$/i.exec(item.name || item.base || '');
  const uncutLvl = Number(/(\d+)/.exec(prop('Level') ?? '')?.[1]) || 0;
  if (uncut && uncutLvl) {
    const u = data.currency(`${uncut[0]} (Level ${uncutLvl})`);
    if (u) return { ...base, mode: 'bulk', title: u.text, subtitle: stack ? `x${stack}` : '', bulk: { id: u.id, text: u.text, image: u.image, group: u.group, stack: Number(stack) || 1 } };
  }

  // Currencies, fragments, essences...: exchange market.
  const cur = (item.name && data.currency(item.name)) || (item.base && data.currency(item.base)) || undefined;
  const stackable = !!stack || rarity === 'Currency' || /Currency|Fragments|Omens|Essences|Runes|Soul Cores|Uncut|Idols|Abyss|Delirium|Breach|Ritual|Expedition|Verisium|Vaal/i.test(item.itemClass);
  // Lineage gems are sold on the exchange, not in the regular search (as in Exiled Exchange 2).
  const lineage = cur?.group === 'LineageSupportGems';
  if (cur && (lineage || (stackable && rarity !== 'Gem' && !/Gems$/.test(item.itemClass)))) {
    return { ...base, mode: 'bulk', title: cur.text, subtitle: stack ? `x${stack}` : '', bulk: { id: cur.id, text: cur.text, image: cur.image, group: cur.group, stack: Number(stack) || 1 } };
  }
  return null;
}

// Turns each modifier line of the item into a search filter.
import type { StatFilter } from './interfaces';
import { bounds, lineText, typesFor, value, withRange } from './util';
import type { ParsedItem } from '../../../parser/item-parser';
import { type PriceDataService, normalizeStat } from '../trade/price-data.service';

export function createStatFilters(item: ParsedItem, data: PriceDataService, range: number, isWaystone: boolean): { stats: StatFilter[]; unmatched: string[] } {
  const isUnique = item.rarity === 'Unique';
  // Mods → site filters. As in Exiled Exchange 2, no mod comes checked: only the pseudo mods
  // (resistances and life) and important properties (pure defense, high elemental damage, waystone rarity).
  const stats: StatFilter[] = [];
  const unmatched: string[] = [];
  for (const mod of item.unidentified ? [] : item.mods) {
    for (const parts of mod.lines) {
      const text = lineText(parts);
      const { key, values } = normalizeStat(text);
      // Tablet: "8 uses remaining" becomes the pseudo "# uses remaining (Tablets)" (EE2); the "Empowers the Map Boss" line does not set the price.
      if (item.itemClass === 'Tablets') {
        const uses = /^(\d+) uses? remaining$/i.exec(text);
        if (uses) {
          const n = Number(uses[1]);
          const id = 'pseudo.pseudo_number_of_uses_remaining';
          if (data.statId('# uses remaining (tablets)', ['pseudo'])) stats.push({ key: id, kind: 'stat', tradeId: id, tag: 'pseudo', text: `${n} uses remaining (Tablets)`, value: n, enabled: true, min: n, max: null });
          continue;
        }
        if (/^Empowers the Map Boss/i.test(text)) continue;
      }
      const opt = data.optionStat(text, typesFor(mod));
      if (opt) {
        stats.push({ key: 'opt:' + text, kind: 'stat', tradeId: opt.id, tag: opt.type as StatFilter['tag'], text, value: null, option: opt.option, enabled: opt.type === 'enchant', min: null, max: null });
        continue;
      }
      const hit = data.statId(key, typesFor(mod));
      if (!hit) {
        unmatched.push(text);
        continue;
      }
      // Repeated line without a number (e.g. two "Legacy of Silver" on Mageblood): a single filter.
      if (values.length === 0 && stats.some((x) => x.tradeId === hit.id)) continue;
      const v = value(values);
      const b = bounds(parts);
      const r = v === null ? { min: null as number | null, max: null as number | null } : withRange(v, item.itemClass === 'Tablets' ? 0 : range, b);
      // Special origin (fractured, crafted, desecrated) or corruption enhancement: tag and, if there is one, the "normal" id of the same mod.
      const origin: StatFilter['origin'] =
        hit.type === 'fractured' ? 'fractured' : hit.type === 'crafted' ? 'crafted' : hit.type === 'desecrated' ? 'desecrated' : hit.type === 'enchant' && mod.origin === 'corrupted' ? 'corrupted' : undefined;
      const alt = origin === 'fractured' || origin === 'crafted' || origin === 'desecrated' ? (data.statId(key, ['explicit'])?.id ?? undefined) : undefined;
      // On a waystone the mods (monster extra damage etc.) do not set the price: they stay hidden and unchecked.
      stats.push({
        key,
        kind: 'stat',
        tradeId: hit.id,
        tag: hit.type as StatFilter['tag'],
        text,
        value: v,
        tier: mod.tier,
        roll: mod.roll,
        enabled: false,
        min: r.min,
        max: r.max,
        hidden: isWaystone || undefined,
        origin,
        alt: alt && alt !== hit.id ? alt : undefined,
        // Default: any (the special modifier OR the normal one); "this type only" is the player's choice.
        anyOrigin: !!(alt && alt !== hit.id),
        ranged: !!b && b.hi > b.lo,
        lo: b?.lo,
        hi: b?.hi,
        variant: isUnique && values.length === 0 && /^legacy of /i.test(text) ? true : undefined,
      });
    }
  }
  return { stats, unmatched };
}

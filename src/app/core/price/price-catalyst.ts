import { scaleParts, type ItemMod, type ModPart, type ParsedItem } from '../item-parser';

/**
 * Tipos de catalisador (como no Exiled Exchange 2): cada um aumenta os modificadores com as etiquetas dele.
 * `normal` e `refined` são os ids dos itens no site de trade (anéis e amuletos usam o normal; joias, o refinado).
 */
export interface CatalystType {
  id: string;
  tags: string[];
  normal: string;
  refined: string;
}

export const CATALYSTS: CatalystType[] = [
  { id: 'life', tags: ['Life'], normal: 'flesh-catalyst', refined: 'refined-flesh-catalyst' },
  { id: 'mana', tags: ['Mana'], normal: 'neural-catalyst', refined: 'refined-neural-catalyst' },
  { id: 'defences', tags: ['Armour', 'Evasion', 'Energy Shield'], normal: 'carapace-catalyst', refined: 'refined-carapace-catalyst' },
  { id: 'physical', tags: ['Physical'], normal: 'uul-netols-catalyst', refined: 'refined-uul-netols-catalyst' },
  { id: 'fire', tags: ['Fire'], normal: 'xophs-catalyst', refined: 'refined-xophs-catalyst' },
  { id: 'cold', tags: ['Cold'], normal: 'tuls-catalyst', refined: 'refined-tuls-catalyst' },
  { id: 'lightning', tags: ['Lightning'], normal: 'eshs-catalyst', refined: 'refined-eshs-catalyst' },
  { id: 'chaos', tags: ['Chaos'], normal: 'chayulas-catalyst', refined: 'refined-chayulas-catalyst' },
  { id: 'attack', tags: ['Attack'], normal: 'reaver-catalyst', refined: 'refined-reaver-catalyst' },
  { id: 'caster', tags: ['Caster'], normal: 'sibilant-catalyst', refined: 'refined-sibilant-catalyst' },
  { id: 'speed', tags: ['Speed'], normal: 'skittering-catalyst', refined: 'refined-skittering-catalyst' },
  { id: 'attribute', tags: ['Attribute'], normal: 'adaptive-catalyst', refined: 'refined-adaptive-catalyst' },
  { id: 'minion', tags: ['Minion'], normal: 'necrotic-catalyst', refined: 'refined-necrotic-catalyst' },
];

/** Quantidades de qualidade que o editor oferece (joias só 0 ou 20). */
export function catalystAmounts(itemClass: string): number[] {
  return itemClass === 'Jewels' ? [0, 20] : [0, 20, 30, 40, 50];
}

/** O item aceita catalisador (EE2): anel, amuleto ou joia, não único e ainda modificável. */
export function canCatalyst(item: ParsedItem): boolean {
  return /^(Rings|Amulets|Jewels)$/.test(item.itemClass) && item.rarity !== 'Unique' && item.rarity !== 'Normal' && !item.corrupted && !item.mirrored && !item.sanctified && !item.unidentified;
}

/** Etiquetas do cabeçalho do modificador ("Damage, Fire — 40% Increased" → ["Damage", "Fire"]). */
function tagsOf(mod: ItemMod): Set<string> {
  return new Set(
    (mod.tags ?? '')
      .split(/[,—]/)
      .map((t) => t.trim())
      .filter((t) => t && !/%\s*Increased/i.test(t)),
  );
}

/**
 * Simula outro catalisador no item (como o editor de qualidade do Exiled Exchange 2): tira o bônus do catalisador atual
 * (volta ao valor base) e aplica `amount`% nos modificadores que têm uma das etiquetas do tipo escolhido.
 * `type` nulo ou `amount` 0 deixa o item sem bônus.
 */
export function applyCatalyst(item: ParsedItem, type: CatalystType | null, amount: number): ParsedItem {
  const out = JSON.parse(JSON.stringify(item)) as ParsedItem;
  const wanted = new Set(type?.tags ?? []);
  for (const mod of out.mods) {
    const base: ModPart[][] = JSON.parse(JSON.stringify(mod.baseLines ?? mod.lines));
    const hit = amount > 0 && [...tagsOf(mod)].some((t) => wanted.has(t));
    if (hit) for (const parts of base) scaleParts(parts, amount);
    mod.lines = base;
    mod.incr = hit ? amount : 0;
  }
  out.quality = amount > 0 ? amount : undefined;
  return out;
}

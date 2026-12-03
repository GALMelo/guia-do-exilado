// Item classes: trade site category, rune equipment type, base sockets and item level limits.
/** Item class ("Item Class:" line) → trade site category. */
export const CLASS_TO_CATEGORY: Record<string, string> = {
  Helmets: 'armour.helmet',
  'Body Armours': 'armour.chest',
  Gloves: 'armour.gloves',
  Boots: 'armour.boots',
  Shields: 'armour.shield',
  Bucklers: 'armour.buckler',
  Foci: 'armour.focus',
  Quivers: 'armour.quiver',
  Amulets: 'accessory.amulet',
  Rings: 'accessory.ring',
  Belts: 'accessory.belt',
  Wands: 'weapon.wand',
  Sceptres: 'weapon.sceptre',
  Staves: 'weapon.staff',
  Bows: 'weapon.bow',
  Crossbows: 'weapon.crossbow',
  'One Hand Maces': 'weapon.onemace',
  'Two Hand Maces': 'weapon.twomace',
  Quarterstaves: 'weapon.warstaff',
  Spears: 'weapon.spear',
  Flails: 'weapon.flail',
  Daggers: 'weapon.dagger',
  Claws: 'weapon.claw',
  'One Hand Swords': 'weapon.onesword',
  'Two Hand Swords': 'weapon.twosword',
  'One Hand Axes': 'weapon.oneaxe',
  'Two Hand Axes': 'weapon.twoaxe',
  Talismans: 'weapon.talisman',
  Jewels: 'jewel',
  'Life Flasks': 'flask.life',
  'Mana Flasks': 'flask.mana',
  Charms: 'flask.charm',
  Waystones: 'map.waystone',
  Relics: 'sanctum.relic',
  Tablets: 'map.tablet',
  'Skill Gems': 'gem.activegem',
  'Support Gems': 'gem.supportgem',
  'Meta Gems': 'gem.metagem',
};

/** Item class → equipment type used in the rune data. */
export const AUG_CATEGORY: Record<string, string> = {
  Staves: 'Staff',
  Quarterstaves: 'Warstaff',
  Foci: 'Focus',
  'Body Armours': 'Body Armour',
};
export const AUG_CLASSES = new Set([
  'Helmets',
  'Body Armours',
  'Gloves',
  'Boots',
  'Shields',
  'Bucklers',
  'Foci',
  'Wands',
  'Sceptres',
  'Staves',
  'Bows',
  'Crossbows',
  'One Hand Maces',
  'Two Hand Maces',
  'Quarterstaves',
  'Spears',
  'Flails',
  'Daggers',
  'Claws',
  'One Hand Swords',
  'Two Hand Swords',
  'One Hand Axes',
  'Two Hand Axes',
  'Talismans',
]);
export function augCategoryOf(itemClass: string): string | null {
  if (!AUG_CLASSES.has(itemClass)) return null;
  return AUG_CATEGORY[itemClass] ?? itemClass.replace(/s$/, '');
}

/** Supports where the level weighs a lot on the price (EE2). */
export const SPECIAL_SUPPORT = new Set(['Empower Support', 'Enlighten Support', 'Enhance Support']);

/** Weapons where physical damage per second sets the price (EE2: axes, swords, maces, bows, quarterstaves, crossbows, spears, flails). */
export const PDPS_CLASSES = new Set([
  'One Hand Axes',
  'Two Hand Axes',
  'One Hand Swords',
  'Two Hand Swords',
  'One Hand Maces',
  'Two Hand Maces',
  'Bows',
  'Quarterstaves',
  'Crossbows',
  'Spears',
  'Flails',
]);

/** Properties with decimals (the minimum cannot be rounded to an integer). */
export const DECIMAL_PROPS = new Set(['aps', 'crit', 'reload_time']);

/** Rune sockets an item of the class comes with (EE2 table); more than that is "exceptional". */
export function baseRuneSockets(itemClass: string): number {
  if (
    /^(Body Armours|Two Hand Axes|Two Hand Maces|Two Hand Swords|Crossbows|Bows|Quarterstaves|Staves|Talismans)$/.test(
      itemClass,
    )
  )
    return 2;
  if (
    /^(Helmets|Shields|Gloves|Boots|One Hand Axes|One Hand Maces|One Hand Swords|Claws|Daggers|Foci|Spears|Flails|Wands|Bucklers|Sceptres)$/.test(
      itemClass,
    )
  )
    return 1;
  return 0;
}

/** Item level that still counts for the price (EE2): wand and staff 81, relic 80, the rest 82. */
export function ilvlCap(itemClass: string): number {
  return itemClass === 'Wands' || itemClass === 'Staves' ? 81 : itemClass === 'Relics' ? 80 : 82;
}

/** The game writes the class sometimes in plural, sometimes in singular ("Tablet", "Tablets"); finds the form the app knows. */
export function canonicalClass(cls: string): string {
  const c = cls.trim();
  if (CLASS_TO_CATEGORY[c] || AUG_CLASSES.has(c)) return c;
  if (/^Tower Augments?$/i.test(c)) return 'Tablets';
  for (const t of [c + 's', c.replace(/s$/, ''), c.replace(/y$/, 'ies')])
    if (CLASS_TO_CATEGORY[t] || AUG_CLASSES.has(t)) return t;
  return c;
}

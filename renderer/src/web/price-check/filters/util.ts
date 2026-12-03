// Small helpers to read item lines and calculate search ranges.
import type { NumFilter } from './interfaces';
import type { ItemMod, ModPart } from '../../../parser/item-parser';

export function lineText(parts: ModPart[]): string {
  return parts.map((p) => p.text ?? p.shown ?? '').join('');
}

export function typesFor(mod: ItemMod): string[] {
  if (mod.origin === 'fractured') return ['fractured', 'explicit'];
  if (mod.origin === 'crafted') return ['crafted', 'explicit'];
  if (mod.origin === 'desecrated' || mod.kind === 'desecrated') return ['desecrated', 'explicit'];
  if (mod.kind === 'implicit') return ['implicit', 'explicit'];
  if (mod.kind === 'rune') return ['rune', 'implicit'];
  if (mod.kind === 'enchant') return ['enchant'];
  return ['explicit', 'fractured', 'crafted', 'desecrated'];
}

export function value(values: number[]): number | null {
  if (!values.length) return null;
  // Like Exiled Exchange 2: "Adds # to #" uses the average of the two values.
  return values.length >= 2 ? (values[0] + values[1]) / 2 : values[0];
}

/** Range (tier min–max) of the line, averaged when there are two values. */
export function bounds(parts: ModPart[]): { lo: number; hi: number } | null {
  const ranged = parts.filter(
    (p) => p.value !== undefined && p.min !== undefined && p.max !== undefined,
  );
  if (!ranged.length) return null;
  const avg = (f: (p: ModPart) => number) =>
    ranged.slice(0, 2).reduce((a, p) => a + f(p), 0) / Math.min(2, ranged.length);
  return { lo: avg((p) => p.min!), hi: avg((p) => p.max!) };
}

/** Most decimals kept in a search value (the game shows at most two). */
const MAX_DECIMALS = 2;

/**
 * Search minimum value: lowers the requested percentage ("Broad (-10%)") from the value the game shows, rounding down
 * to the same precision as that value (1.5 → 1.3 with 10%; exact search keeps 1.5 instead of turning it into 1).
 * Also applies to mods with a tier range and to the ones quality increased (62 → 55; 38 → 34): the range is not considered,
 * otherwise the broad search barely changed the minimum (62 → 61).
 */
export function withRange(
  v: number,
  percent: number,
  _b?: { lo: number; hi: number } | null,
): { min: number; max: number | null } {
  const f = percent / 100;
  const decimals = Number.isInteger(v) ? 0 : Math.min(MAX_DECIMALS, String(v).split('.')[1]?.length ?? 0);
  const scale = 10 ** decimals;
  const reduced = v >= 0 ? v * (1 - f) : v * (1 + f);
  // The tiny epsilon keeps float noise (0.15 × 3 = 0.44999…) from rounding a step down.
  return { min: Math.floor(reduced * scale + 1e-9) / scale, max: null };
}

export const num = (v: string | undefined): number | null => {
  const m = /-?\d+(?:[.,]\d+)?/.exec(v ?? '');
  return m ? parseFloat(m[0].replace(',', '.')) : null;
};

/** "10-20" → average. */
export function avgRange(text: string): number {
  const m = [...text.matchAll(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/g)];
  return m.reduce((a, x) => a + (parseFloat(x[1]) + parseFloat(x[2])) / 2, 0);
}

/** A numeric filter that starts on only when it has a value. */
export const nf = (v: number | null | undefined, enabled = false): NumFilter => ({
  enabled: enabled && !!v,
  min: v ?? null,
  max: null,
});

/** Range of a decimal property: lower reload is better (maximum only); the others, minimum only. */
export function propRange(
  propKey: string,
  v: number,
  percent: number,
): { min: number | null; max: number | null } {
  const f = percent / 100;
  const r2 = (x: number, up: boolean) =>
    (up ? Math.ceil(x * 100 - 1e-9) : Math.floor(x * 100 + 1e-9)) / 100;
  if (propKey === 'reload_time') return { min: null, max: r2(v * (1 + f), true) };
  return { min: r2(v * (1 - f), false), max: null };
}

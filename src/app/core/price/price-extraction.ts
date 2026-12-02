import type { ParsedItem } from '../item-parser';
import { augCategoryOf } from './price-build';
import { normalizeStat, type Augment } from './price-data.service';

/** Uma runa (ou núcleo d'alma) encaixada no item e quantas vezes ela aparece. */
export interface SocketedAugment {
  name: string;
  count: number;
}

/**
 * Descobre quais runas estão encaixadas no item (como o "Σ" do Exiled Exchange 2): cada linha "(rune)" do item é comparada com os
 * efeitos das runas conhecidas para o tipo do equipamento. Duas runas iguais aparecem somadas ("+18" em vez de duas vezes "+9"),
 * então o valor da linha pode ser um múltiplo inteiro do valor da runa.
 */
export function socketedAugments(item: ParsedItem, augments: Augment[]): SocketedAugment[] {
  const cat = augCategoryOf(item.itemClass);
  if (!cat) return [];
  const pool = augments.filter((a) => (a.kind === 'rune' || a.kind === 'soulcore') && a.effects.some((e) => e.cats.includes(cat)));
  const found = new Map<string, { lines: number; effects: number }>();
  for (const mod of item.mods) {
    if (mod.kind !== 'rune') continue;
    for (const parts of mod.lines) {
      const text = parts.map((p) => p.text ?? p.shown ?? '').join('');
      const { key, values } = normalizeStat(text);
      let best: { aug: Augment; k: number; effects: number } | null = null;
      for (const a of pool) {
        const effs = a.effects.filter((e) => e.cats.includes(cat));
        for (const e of effs) {
          // Os dados trazem faixas (mín, máx): só os primeiros números, um por "#" do texto, valem.
          const ev = e.values.slice(0, (e.text.match(/#/g) ?? []).length);
          if (normalizeStat(e.text).key !== key || ev.length !== values.length) continue;
          // Quantas runas iguais explicam o valor da linha (1 = uma runa).
          const k = ev.length ? Math.round(values[0] / (ev[0] || 1)) : 1;
          if (k < 1 || k > 6 || ev.some((v, i) => Math.abs(v * k - values[i]) > 0.01)) continue;
          if (!best || k < best.k) best = { aug: a, k, effects: effs.length };
        }
      }
      if (!best) continue;
      const cur = found.get(best.aug.name) ?? { lines: 0, effects: best.effects };
      cur.lines += best.k;
      found.set(best.aug.name, cur);
    }
  }
  // Um núcleo com vários efeitos gera várias linhas: o número de runas é linhas ÷ efeitos.
  return [...found.entries()].map(([name, v]) => ({ name, count: Math.max(1, Math.round(v.lines / v.effects)) }));
}

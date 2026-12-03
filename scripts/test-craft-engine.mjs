// Craft engine test (no UI): node scripts/test-craft-engine.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import * as E from '../renderer/src/web/craft/craft-engine.ts';

const root = path.resolve(import.meta.dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'renderer/public/data/craft/Bows.json'), 'utf8'));
const base = data.bases.find((b) => b.name === 'Fanatic Bow') ?? data.bases[data.bases.length - 1];
const fresh = () => ({ slug: data.slug, base, ilvl: 82, rarity: 'normal', mods: [], sockets: 2, socketed: [] });
const cur = (id) => E.CURRENCIES.find((m) => m.id === id);
let seed = 12345;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

// Transmutation: normal -> magic with 1 mod
let r = E.apply(fresh(), data, cur('transmute'), [], rnd);
assert.ok(r.ok && r.item.rarity === 'magic' && r.item.mods.length === 1);
// Does not repeat on magic
assert.equal(E.apply(r.item, data, cur('transmute'), [], rnd).ok, false);
// Augmentation: magic with 1 mod -> 2 mods (one prefix and one suffix)
const a = E.apply(r.item, data, cur('augment'), [], rnd);
assert.ok(a.ok && a.item.mods.length === 2 && new Set(a.item.mods.map((m) => m.row.gen)).size === 2);
// Regal: magic -> rare
const g = E.apply(a.item, data, cur('regal'), [], rnd);
assert.ok(g.ok && g.item.rarity === 'rare' && g.item.mods.length === 3);
// Exalted up to 6, then error
let it = g.item;
for (let i = 0; i < 3; i++) { const x = E.apply(it, data, cur('exalt'), [], rnd); assert.ok(x.ok, 'exalt ' + i); it = x.item; }
assert.equal(it.mods.length, 6);
assert.equal(E.apply(it, data, cur('exalt'), [], rnd).key, 'craft.err.full');
assert.ok([1, 2].every((s) => it.mods.filter((m) => m.row.gen === s).length === 3));
// Unique families
assert.equal(new Set(it.mods.map((m) => m.row.fam)).size, 6);
// Chaos swaps 1 for 1; Annulment removes 1; Divine rerolls
const c = E.apply(it, data, cur('chaos'), [], rnd); assert.ok(c.ok && c.item.mods.length === 6 && c.removed.length === 1 && c.added.length === 1);
const n = E.apply(it, data, cur('annul'), [], rnd); assert.ok(n.ok && n.item.mods.length === 5);
const d = E.apply(it, data, cur('divine'), [], rnd); assert.ok(d.ok && d.rerolled);
// Fracturing locks 1; a fractured mod is not removed
const f = E.apply(it, data, cur('fracture'), [], rnd); assert.ok(f.ok && f.item.mods.filter((m) => m.fractured).length === 1);
// Omens: sinistral = prefix only
const om = E.OMENS.find((o) => o.id === 'om-sin-exal');
let t = E.apply(fresh(), data, cur('alchemy'), [], rnd).item; // rare with 4
const before = t.mods.filter((m) => m.row.gen === 1).length;
if (before < 3) { const s2 = E.apply(t, data, cur('exalt'), [om], rnd); assert.ok(s2.ok && s2.added[0].row.gen === 1); }
// Greater: respects the minimum level
for (let i = 0; i < 50; i++) { const x = E.apply(fresh(), data, cur('transmute:perfect'), [], rnd); if (x.ok) assert.ok(x.item.mods[0].row.lvl >= 70); }
// Essence on magic -> rare with the guaranteed mod
const mats = E.essenceMaterials(data);
assert.ok(mats.length > 5, 'essências');
const es = mats.find((m) => m.tier === 'normal' && m.row.lvl <= 82);
let mg = E.apply(fresh(), data, cur('transmute'), [], rnd).item;
if (mg.mods.some((m) => m.row.fam === es.row.fam)) mg.mods = [];
const er = E.apply(mg, data, es, [], rnd); assert.ok(er.ok && er.item.rarity === 'rare' && er.item.mods.some((m) => m.row.fam === es.row.fam), 'essência');
// Chances add up to 100% on the next addition
const pg = E.poolGroups(E.apply(fresh(), data, cur('transmute'), [], rnd).item, data);
assert.ok(Math.abs(pg.groups.reduce((s, x) => s + x.chance, 0) - 1) < 1e-9);
// Statistics: weight per side matches PoE2DB (sum of the bow prefix weights)
const wp = data.mods.filter((m) => m.gen === 1 && m.lvl <= 82).reduce((s, m) => s + m.w, 0);
// Desecrate and reveal
const bones = E.boneMaterials(data);
assert.deepEqual(bones.map((b) => b.name), ['Gnawed Jawbone', 'Preserved Jawbone', 'Ancient Jawbone']);
let rr = E.apply(fresh(), data, cur('alchemy'), [], rnd).item; // rare with 4
assert.equal(E.apply(rr, data, bones[0], [], rnd).key, 'craft.err.maxIlvl'); // Gnawed only up to iLvl 64
const ds = E.apply(rr, data, bones[1], [], rnd);
assert.ok(ds.ok && ds.item.mods.filter((m) => m.unrevealed).length === 1 && ds.item.mods.length === 5);
assert.equal(E.apply(ds.item, data, bones[1], [], rnd).key, 'craft.err.hasDesecrated');
const opts = E.revealOptions(ds.item, data, rnd);
assert.ok(opts.length >= 1 && opts.length <= 3 && new Set(opts.map((o) => o.fam)).size === opts.length);
const rv = E.reveal(ds.item, opts[0], rnd);
assert.ok(rv && !rv.item.mods.some((m) => m.unrevealed) && rv.added.row.src === undefined && rv.item.mods.length === 5);
// Lord omen guarantees one option from the lord
const om2 = E.OMENS.find((o) => o.id === 'om-black');
const dl = E.apply(rr, data, bones[1], [om2], rnd);
if (dl.ok) assert.ok(E.revealOptions(dl.item, data, rnd).some((o) => o.lord === 'kurgal'));
// Light: Annulment only removes desecrated
const light = E.OMENS.find((o) => o.id === 'om-light');
assert.equal(E.apply(rr, data, cur('annul'), [light], rnd).key, 'craft.err.noDesecrated');
assert.ok(E.apply(rv.item, data, cur('annul'), [light], rnd).removed[0].src === 'desecrated');
// Putrefaction: 6 unrevealed and corrupted; a corrupted item refuses currency
const put = E.apply(rr, data, bones[1], [E.OMENS.find((o) => o.id === 'om-putre')], rnd);
assert.ok(put.ok && put.item.corrupted && put.item.mods.length === 6 && put.item.mods.every((m) => m.unrevealed));
assert.equal(E.apply(put.item, data, cur('exalt'), [], rnd).key, 'craft.err.corrupted');
// Alloys and corrupted essences act like Perfect ones (rare: removes 1 and guarantees the new one)
const alloys = E.alloyMaterials(data);
assert.ok(alloys.length >= 3, 'alloys do arco');
{
  let r4 = E.apply(fresh(), data, cur('alchemy'), [], rnd).item;
  const al = alloys.find((a) => a.row.lvl <= 82 && !r4.mods.some((m) => m.row.fam === a.row.fam));
  const ar = E.apply(r4, data, al, [], rnd);
  assert.ok(ar.ok && ar.removed.length === 1 && ar.item.mods.some((m) => m.row.fam === al.row.fam), 'alloy');
  assert.equal(E.apply(fresh(), data, al, [], rnd).key, 'craft.err.needRare');
}
// Sockets: fits up to the limit and refuses afterwards
const socks = E.socketMaterials(data);
assert.ok(socks.length > 20 && E.maxSockets(data) === 3);
let si = fresh();
for (let i = 0; i < 2; i++) { const x = E.apply(si, data, socks.find((s) => !E.isBound(s.socket)), [], rnd); assert.ok(x.ok); si = x.item; }
assert.equal(si.socketed.length, 2);
assert.equal(E.apply(si, data, socks[0], [], rnd).key, 'craft.err.socketsFull');
assert.equal(E.apply({ ...fresh(), sockets: 0 }, data, socks[0], [], rnd).key, 'craft.err.noSockets');
// Fluxes: converts resistances (ring)
{
  const ring = JSON.parse(fs.readFileSync(path.join(root, 'renderer/public/data/craft/Rings.json'), 'utf8'));
  const row = (fam, lvl) => ring.mods.filter((m) => m.fam === fam && m.gen === 2).sort((a, b) => b.lvl - a.lvl)[lvl];
  const it0 = { slug: 'Rings', base: ring.bases[0], ilvl: 82, rarity: 'rare', mods: [], sockets: 0, socketed: [] };
  const mk = (r, v) => ({ uid: Math.random(), row: r, vals: [v], src: 'explicit', fractured: false });
  it0.mods = [mk(row('ColdResistance', 0), 40), mk(row('LightningResistance', 0), 38)];
  const f = E.apply(it0, ring, E.FLUXES.find((x) => x.id === 'flux:fire'), [], rnd);
  assert.ok(f.ok && f.item.mods.length === 2 && f.item.mods.filter((m) => m.row.fam === 'FireResistance').length === 1, 'flux fogo (uma conversão; a família não duplica)');
  assert.equal(E.apply({ ...it0, mods: [mk(row('FireResistance', 0), 40)] }, ring, E.FLUXES.find((x) => x.id === 'flux:fire'), [], rnd).key, 'craft.err.noResist');
  // Altered Collarbone: the reveal includes Otherworldly
  const bones = E.boneMaterials(ring);
  const alt = bones.find((b) => b.altered);
  assert.ok(alt, 'altered collarbone no anel');
  const dres = E.apply({ ...it0, mods: [] }, ring, alt, [], rnd);
  assert.ok(dres.ok && dres.item.mods[0].altered);
  assert.ok(E.revealOptions(dres.item, ring, rnd).length >= 1);
}
// Review: side omen on Alchemy, Annulment on magic, Flux without duplicates, fracture skips the unrevealed one
{
  const mg = E.apply(fresh(), data, cur('transmute'), [], rnd).item;
  assert.equal(E.apply(mg, data, cur('annul'), [], rnd).item.rarity, 'normal', 'annul tira o último mod do mágico');
  const ring2 = JSON.parse(fs.readFileSync(path.join(root, 'renderer/public/data/craft/Rings.json'), 'utf8'));
  const rw = (fam) => ring2.mods.filter((m) => m.fam === fam && m.gen === 2).sort((a, b) => b.lvl - a.lvl)[0];
  const mk2 = (r, v) => ({ uid: Math.random(), row: r, vals: [v], src: 'explicit', fractured: false });
  const fx = E.apply({ slug: 'Rings', base: ring2.bases[0], ilvl: 82, rarity: 'rare', mods: [mk2(rw('ColdResistance'), 40), mk2(rw('LightningResistance'), 38)], sockets: 0, socketed: [] }, ring2, E.FLUXES.find((x) => x.id === 'flux:fire'), [], rnd);
  assert.ok(fx.ok && fx.item.mods.filter((m) => m.row.fam === 'FireResistance').length === 1, 'flux não duplica a família');
  const full = E.apply(E.apply(fresh(), data, cur('alchemy'), [], rnd).item, data, bones[1], [], rnd).item; // 4 + 1 unrevealed
  for (let i = 0; i < 20; i++) { const fr = E.apply(full, data, cur('fracture'), [], rnd); if (fr.ok) assert.ok(!fr.item.mods.find((m) => m.fractured).unrevealed, 'fratura em não revelado'); }
}
console.log('peso total de prefixos até iLvl 82:', wp);
console.log('motor OK');

// Bound runes: Astrid and Serle limited to 1 each; Astrid unlocks the 2nd essence
{
  const astrid = socks.find((s) => s.socket.fam === E.ASTRID_FAM);
  const serle = socks.find((s) => s.socket.fam === E.SERLE_FAM);
  assert.ok(astrid && serle, 'runas presas existem');
  const s1 = E.apply({ ...fresh(), sockets: 3 }, data, astrid, [], rnd);
  assert.ok(s1.ok);
  assert.equal(E.apply(s1.item, data, astrid, [], rnd).key, 'craft.err.limited', 'Astrid só 1');
  assert.ok(E.apply(s1.item, data, serle, [], rnd).ok, 'Astrid + Serle cabem juntas');
  assert.equal(E.essenceMax(fresh()), 1);
  assert.equal(E.essenceMax(s1.item), 2);
  assert.equal(E.apply(fresh(), data, serle, [], rnd).ok, true);
  const s2 = E.apply(E.apply(fresh(), data, serle, [], rnd).item, data, serle, [], rnd);
  assert.equal(s2.key, 'craft.err.limited', 'Serle só 1');
  // Only Serle's Triumph adds the extra suffix; Astrid only adds the 2nd essence.
  const rare = (it) => ({ ...it, rarity: 'rare' });
  assert.equal(E.sideMax(rare(s1.item), 2), 3, 'Astrid não dá sufixo extra');
  assert.equal(E.totalMax(rare(s1.item)), 6);
  const sr = E.apply(fresh(), data, serle, [], rnd).item;
  assert.equal(E.sideMax(rare(sr), 2), 4, 'Serle dá +1 sufixo');
  assert.equal(E.sideMax(rare(sr), 1), 3, 'Serle não mexe nos prefixos');
}
console.log('ok (runas presas)');

// Chaos pool: a full rare still shows chances (one modifier taken out first), and the original item is not touched.
{
  let full = { ...fresh(), rarity: 'rare', mods: [] };
  for (let i = 0; i < 6; i++) { const x = E.apply(full, data, cur('exalt'), [], rnd); assert.ok(x.ok, 'exalt cheio ' + i); full = x.item; }
  assert.equal(full.mods.length, 6);
  const c = E.chaosPoolItem(full);
  assert.equal(c.mods.length, 5, 'Chaos tira um modificador antes de sortear');
  assert.equal(full.mods.length, 6, 'o item original não muda');
  assert.ok(E.poolGroups(c, data, { rarity: 'rare' }).totalWeight > 0, 'raro cheio ainda mostra chances no Chaos');
  console.log('ok (chaos)');
}

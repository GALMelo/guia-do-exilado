// Checks the tablet, relic and item base searches against all their data, in both game languages:
// every token matches its own line and no other one, and minimum values accept exactly the numbers >= n.
// Usage: npm run test:regex
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';

// The app imports TypeScript files without extension.
registerHooks({
  resolve: (spec, ctx, next) => (spec.startsWith('./') && !path.extname(spec) && ctx.parentURL?.endsWith('.ts') ? next(spec + '.ts', ctx) : next(spec, ctx)),
});
const { statLines, modTokens, numberAtLeast, hasMin } = await import('../renderer/src/web/stash-search/mod-regex.ts');

const root = path.resolve(import.meta.dirname, '..');
const dir = path.join(root, 'renderer', 'public', 'data', 'regex');
let errors = 0;
let checked = 0;
const fail = (msg) => {
  if (++errors <= 30) console.log('ERRO: ' + msg);
};

for (const n of [1, 5, 9, 10, 45, 99, 100, 105, 199, 250, 999, 1000]) {
  const rx = new RegExp(`^${numberAtLeast(n)}$`);
  for (let v = 0; v <= 2500; v++) if (rx.test(String(v)) !== v >= n) fail(`numberAtLeast(${n}) errou em ${v}`);
}

/** A sample of the line as the item shows it. */
const sample = (line, n) => line.replace(/#/g, String(n));

const allBases = fs.readdirSync(dir).flatMap((file) => JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')).bases.map((b) => ({ file, ...b })));

for (const file of fs.readdirSync(dir)) {
  const data = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  const lines = statLines(data);
  for (const lang of ['en', 'pt']) {
    const tokens = modTokens(data, lang);
    const of = (l) => (lang === 'pt' ? l.pt : l.en);
    for (const l of lines) {
      const term = tokens.term(l.key);
      if (!term) {
        fail(`${file} ${lang}: sem token para "${of(l)}"`);
        continue;
      }
      const rx = new RegExp(term, 'i');
      checked++;
      if (!rx.test(sample(of(l), 7))) fail(`${file} ${lang}: "${term}" não acha "${of(l)}"`);
      const own = [of(l), ...l.alt.map((a) => a[lang])].map((o) => o.toLowerCase());
      for (const a of l.alt) if (!rx.test(sample(a[lang], 1))) fail(`${file} ${lang}: "${term}" não acha o singular "${a[lang]}"`);
      for (const o of [...lines.map(of), ...lines.flatMap((x) => x.alt.map((a) => a[lang])), ...data.extra[lang]]) {
        if (!own.includes(o.toLowerCase()) && rx.test(sample(o, 7))) fail(`${file} ${lang}: "${term}" de "${of(l)}" também acha "${o}"`);
      }
      if (l.dec) {
        if (!rx.test(sample(of(l), 7.86))) fail(`${file} ${lang}: "${term}" não acha o decimal de "${of(l)}"`);
        if (hasMin(l)) {
          const min = new RegExp(tokens.term(l.key, 6), 'i');
          if (!min.test(sample(of(l), 6.5)) || !min.test(sample(of(l), 18.4))) fail(`${file} ${lang}: mínimo não acha decimal em "${of(l)}" (${min.source})`);
          if (min.test(sample(of(l), 5.86))) fail(`${file} ${lang}: mínimo conta a casa decimal em "${of(l)}" (${min.source})`);
        }
      }
      if (hasMin(l)) {
        const min = new RegExp(tokens.term(l.key, 45), 'i');
        if (!min.test(sample(of(l), 45)) || !min.test(sample(of(l), 120))) fail(`${file} ${lang}: mínimo não acha "${of(l)}" (${min.source})`);
        if (min.test(sample(of(l), 12))) fail(`${file} ${lang}: mínimo aceita valor menor em "${of(l)}" (${min.source})`);
      }
    }
    for (const b of data.bases) {
      const name = lang === 'pt' ? b.pt : b.en;
      const term = tokens.base(b.en);
      if (!new RegExp(term, 'i').test(name)) fail(`${file} ${lang}: base "${term}" não acha "${name}"`);
      // Tablet and relic types go without a class term: their search must not hit any other item.
      if (data.word) {
        const hit = allBases.find((o) => o.file !== file && new RegExp(term, 'i').test(o[lang]));
        if (hit) fail(`${file} ${lang}: base "${term}" também acha "${hit[lang]}"`);
      }
    }
  }
}

console.log(errors ? `${errors} erro(s) em ${checked} buscas` : `Tudo certo: ${checked} buscas conferidas.`);
process.exit(errors ? 1 : 0);

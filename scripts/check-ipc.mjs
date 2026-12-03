// Checks that the bridge between the main process and the interface is written the same way in its four places.
// Usage: npm run check:ipc
// 1) main/src/preload.cjs (window.exilado) against ipc/types.ts (ExiladoBridge): same members;
// 2) every channel the preload invokes/sends has a handler in the main process, and every channel it listens to is sent by it;
// 3) the OBS shim (main/src/server/obs-server.cjs) only uses members and channels the preload has.
import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';

const root = path.resolve(import.meta.dirname, '..');
const mainDir = path.join(root, 'main/src');
let errors = 0;
let warnings = 0;
const fail = (msg) => {
  errors++;
  console.log('ERRO: ' + msg);
};
const warn = (msg) => {
  warnings++;
  console.log('aviso: ' + msg);
};

/* 1) preload: loaded with a fake Electron; each member is called once to see which channel it uses */
let exposed = null;
let calls = [];
const fakeElectron = {
  contextBridge: { exposeInMainWorld: (_name, api) => (exposed = api) },
  ipcRenderer: {
    invoke: (channel) => (calls.push(['invoke', channel]), Promise.resolve()),
    send: (channel) => calls.push(['send', channel]),
    on: (channel) => calls.push(['on', channel]),
    removeListener: () => undefined,
  },
};
const originalLoad = Module._load;
Module._load = function (request, ...rest) {
  return request === 'electron' ? fakeElectron : originalLoad.call(this, request, ...rest);
};
Module.createRequire(import.meta.url)(path.join(mainDir, 'preload.cjs'));
Module._load = originalLoad;
if (!exposed) throw new Error('preload.cjs did not expose window.exilado');

/** path ("config.get") → channels it uses, as [kind, channel] */
const preload = new Map();
const walk = (obj, prefix) => {
  for (const [key, value] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'function') {
      calls = [];
      try {
        value(() => undefined, 0, 0);
      } catch {
        /* a member that needs real arguments still shows its channel before failing */
      }
      preload.set(p, calls);
    } else if (value && typeof value === 'object') walk(value, p);
    else preload.set(p, []);
  }
};
walk(exposed, '');

/* 2) ipc/types.ts: members of ExiladoBridge (nested objects become "a.b") */
const typesFile = path.join(root, 'ipc/types.ts');
const sf = ts.createSourceFile(typesFile, fs.readFileSync(typesFile, 'utf8'), ts.ScriptTarget.Latest, true);
const interfaces = new Map();
sf.forEachChild((n) => {
  if (ts.isInterfaceDeclaration(n)) interfaces.set(n.name.text, n.members);
});
const typed = new Set();
const walkType = (members, prefix) => {
  for (const m of members) {
    if (!m.name) continue;
    const p = prefix ? `${prefix}.${m.name.getText(sf)}` : m.name.getText(sf);
    const t = ts.isPropertySignature(m) ? m.type : null;
    if (t && ts.isTypeLiteralNode(t)) walkType(t.members, p);
    else if (t && ts.isTypeReferenceNode(t) && interfaces.has(t.typeName.getText(sf)) && prefix === '') walkType(interfaces.get(t.typeName.getText(sf)), p);
    else typed.add(p);
  }
};
if (!interfaces.has('ExiladoBridge')) throw new Error('ExiladoBridge not found in ipc/types.ts');
walkType(interfaces.get('ExiladoBridge'), '');

for (const p of preload.keys()) if (!typed.has(p)) fail(`window.exilado.${p} existe no preload.cjs mas não em ipc/types.ts`);
for (const p of typed) if (!preload.has(p)) fail(`window.exilado.${p} está em ipc/types.ts mas não no preload.cjs`);

/* 3) main process: handlers and the channels it sends */
const mainFiles = [];
const collect = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) collect(f);
    else if (e.name.endsWith('.cjs') && e.name !== 'preload.cjs') mainFiles.push(f);
  }
};
collect(mainDir);
const handles = new Set();
const listens = new Set();
const sends = new Set();
let obsServerSrc = '';
for (const f of mainFiles) {
  let src = fs.readFileSync(f, 'utf8');
  if (f.endsWith('obs-server.cjs')) {
    obsServerSrc = src;
    // The shim is page code sent to OBS, not main process code.
    src = src.replace(/const SHIM = `[\s\S]*?`;/, '');
  }
  for (const m of src.matchAll(/ipcMain\.handle\(\s*'([^']+)'/g)) handles.add(m[1]);
  for (const m of src.matchAll(/ipcMain\.on\(\s*'([^']+)'/g)) listens.add(m[1]);
  for (const m of src.matchAll(/\bsend\([^,()]*(?:\([^()]*\))?[^,()]*,\s*'([\w-]+:[\w-]+)'/g)) sends.add(m[1]);
  for (const m of src.matchAll(/webContents\.send\(\s*'([^']+)'/g)) sends.add(m[1]);
}

const used = { invoke: new Set(), send: new Set(), on: new Set() };
for (const [p, list] of preload) {
  for (const [kind, channel] of list) {
    used[kind].add(channel);
    if (kind === 'invoke' && !handles.has(channel)) fail(`${p} chama '${channel}' (invoke), mas nenhum ipcMain.handle responde`);
    if (kind === 'send' && !listens.has(channel)) fail(`${p} manda '${channel}', mas nenhum ipcMain.on escuta`);
    if (kind === 'on' && !sends.has(channel)) warn(`${p} escuta '${channel}', mas o processo principal não manda esse canal com o nome escrito (pode ser montado na hora)`);
  }
}
for (const c of handles) if (!used.invoke.has(c)) warn(`ipcMain.handle('${c}') não é usado pelo preload.cjs`);
for (const c of listens) if (!used.send.has(c)) warn(`ipcMain.on('${c}') não é usado pelo preload.cjs`);
for (const c of sends) if (!used.on.has(c)) fail(`o processo principal manda '${c}', mas o preload.cjs não escuta esse canal`);

/* 4) OBS shim: same members and channels as the preload */
const apiSrc = obsServerSrc.match(/var api = (\{[\s\S]*?\n {2}\});/);
if (!apiSrc) fail('não achei o "var api" do SHIM em obs-server.cjs');
else {
  const sandbox = {
    on: (channel) => ({ __on: channel }),
    noop: () => undefined,
    offs: () => undefined,
    fetch: () => Promise.resolve(),
    encodeURIComponent,
    key: '',
  };
  const api = vm.runInNewContext('(' + apiSrc[1] + ')', sandbox);
  const walkShim = (obj, prefix) => {
    for (const [k, v] of Object.entries(obj)) {
      const p = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !v.__on) {
        walkShim(v, p);
        continue;
      }
      if (!preload.has(p)) {
        fail(`o SHIM do OBS tem window.exilado.${p}, que não existe no preload.cjs`);
        continue;
      }
      const real = preload.get(p).find(([kind]) => kind === 'on');
      if (v && v.__on && (!real || real[1] !== v.__on)) fail(`o SHIM do OBS escuta '${v.__on}' em ${p}, mas o preload.cjs usa '${real ? real[1] : '(nenhum)'}'`);
    }
  };
  walkShim(api, '');
}

console.log(`ponte: ${preload.size} membros, ${handles.size + listens.size} canais recebidos e ${sends.size} enviados pelo processo principal`);
if (errors) {
  console.log(`\n${errors} problema(s) na ponte.`);
  process.exit(1);
}
console.log(warnings ? `\nPonte certa (${warnings} aviso(s) acima).` : '\nPonte certa nos quatro lugares.');

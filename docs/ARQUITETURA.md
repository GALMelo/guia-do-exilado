# Arquitetura do Guia do Exilado

Visão geral de como o app é organizado, para quem for contribuir. As regras de privacidade e de segurança estão em
[REGRAS.md](REGRAS.md) e [SEGURANCA.md](SEGURANCA.md); o estado das entregas, em [STATUS.md](STATUS.md).

## Camadas

```
Electron (processo principal, electron/*.cjs)
  ├─ janela principal  → Angular (aba Campanha, Regex, Mapas, Macros, Configurações...)
  ├─ overlays (janelas transparentes, sempre no topo, gde://<host>/)
  │     HUD (#/hud) · popup de item e waystone (#/item) · menu de macros (#/macros) · menu rápido de regex (#/regex-quick, só o menu compacto, sempre junto ao mouse)
  ├─ ícone na bandeja, atalhos globais (só com o PoE 2 em foco), tail do Client.txt
  └─ servidor local do OBS (127.0.0.1, opcional)
```

O processo principal é o dono do que depende do sistema (arquivos, janelas, teclas, foco do jogo). A janela principal do
Angular é a dona do **estado do jogo** (guia, cronômetro, nível) e publica um *snapshot* para o HUD.

## Processo principal (`electron/`)

| Arquivo | Papel |
| --- | --- |
| `main.cjs` | Janelas, bandeja, IPC, atalhos, ESC segurado, omnikey, macros, menu rápido de regex, espelho do OBS (posição dos overlays) |
| `preload.cjs` | Ponte segura (`window.exilado`) entre o Angular e o processo principal |
| `log-watcher.cjs` | Lê o final do `Client.txt` (área, nível, morte, login) a cada 500 ms |
| `win32.cjs` | Janela em primeiro plano (somente leitura) e teclas (`keybd_event`) nas poucas ações permitidas |
| `poe-paths.cjs` | Acha o `Client.txt` (Steam, GGG, Epic) |
| `store.cjs` | Config e estado em JSON no `userData` |
| `updater.cjs` | Atualização pelo GitHub Releases (confere tamanho e SHA-256) |
| `channel.cjs` | Selo da live: lê um JSON público do GitHub (ver [TWITCH_STATUS.md](TWITCH_STATUS.md)) |
| `obs-server.cjs` | Servidor local que serve os overlays e o app aberto, ao vivo, para o OBS (sem imagens) |
| `trade.cjs` | Checagem de preço: site de trade da GGG e poe.ninja (hosts fechados, limites `X-Rate-Limit-*`, cache) |

A checagem de preço tem duas janelas: `#/price` (filtros e lista) e `#/price-tip` (prévia do item do anúncio sob o mouse). A prévia é uma janela transparente que ignora o mouse (`setIgnoreMouseEvents`), posicionada por `placePriceTip()` ao lado da janela de preço; o renderer envia `price:tip` (item simplificado por `core/price/price-tip.ts` + topo da linha) e `price:tip-size`.

**Buscar no Trade (waystones):** `core/waystone-trade.ts` monta a consulta e a URL do site de trade (módulo puro, testado com
`npm test`); `core/waystone-trade.service.ts` junta os critérios de Mapas, os filtros do cartão Filtros do Trade, a liga
(`config.price.league`, a mesma da Economia e da checagem de preço) e os IDs dos stats (`price:data`, cache de 24 h com fallback),
e abre a URL com `files.openExternal`. Mods sem ID vão para o `debug.log` por `price:log-unmatched`.

### Overlays e zoom

Cada overlay carrega por uma origem própria (`gde://overlay`, `gde://item`, `gde://regex`): o zoom do Chromium vale por
origem. A janela principal usa o zoom do ajuste "Tamanho do texto do app"; HUD, macros e regex escalam com a altura da
tela (base 1080p) e o ajuste do HUD; o popup de item/waystone é 30% menor.

O HUD deixa o clique atravessar a janela transparente. Os retângulos dos botões são enviados pelo renderer (`hud:rects`) e o
processo principal libera o mouse só quando o cursor está em cima de um deles (sem `forward`, que pesava no jogo).

### Menu rápido de regex (F6)

`regexItems()` monta a lista (favoritas, na ordem de Meus RegEx), o overlay escolhe e `pickRegex()` copia a busca e, se a
opção estiver ligada, envia Ctrl+F e Ctrl+V. Teclas 1–9, setas e Enter só ficam registradas enquanto o menu está aberto.

### Espelho do OBS

`obs-server.cjs` serve a página do OBS (uma Fonte de Navegador), os arquivos do próprio app (`/app/`, só leitura) e um fluxo de
eventos (SSE). **Nada é capturado como imagem**: cada overlay (HUD, timer, notas, item, macros, regex) é a mesma rota do Angular
carregada num `iframe` dentro do OBS, que recebe os mesmos dados da janela real.

- `send()` em `main.cjs` repassa ao OBS (`obs.publish`, evento `ov`) o que as janelas de overlay recebem (`hud:state`, `widgets:state`,
  `macros:show`, `regex:show`/`regex:key`, `item:show`). O `SHIM` do `obs-server.cjs` simula o `window.exilado` no `iframe`.
- A cada 200 ms `obsMirrorTick()` manda só posição, tamanho e visibilidade de cada janela (`OBS_OVERLAYS`); durante um arrasto
  (`obsPushOverlay()`) a posição vai a ~60 vezes por segundo.
- **App aberto por cima do jogo (ESC):** a janela principal grava o próprio DOM com rrweb (`core/obs-app-view.service.ts`), só sob
  demanda (`obs:app-view`), e a página do OBS reproduz ao vivo (`electron/vendor/rrweb.min.js`, cópia de `node_modules/rrweb/dist`).
  O cursor é a posição real do mouse (`obsCursorTick()`, evento `cur`). Abrir o app pela bandeja não vai para o OBS.
- Links: `/?key=…` (tela inteira) ou `&only=hud|alarm|note|main` (um overlay por fonte, no tamanho dele).
- Só janelas do próprio app, nunca o jogo. Protegido por chave nos dados e restrito a 127.0.0.1.

## Angular (`src/app/`)

| Pasta | Conteúdo |
| --- | --- |
| `core/` | Serviços: `LogWatcherService`, `GuideEngine`, `TimerService`, `LevelService`, `HudSyncService`, `ConfigService`, `DataService`, `MapInfoService`, i18n |
| `pages/` | `campaign` (Progressão, Recompensas, Desempenho), `regex`, `maps`, `macros`, `settings`, `coming-soon` (Profit e Craft) |
| `hud/`, `item/`, `macros/`, `quick-regex/`, `price/` | Overlays do jogo (`price/` = checagem de preço; lógica em `core/price/`) |
| `shared/` | Ícones, texto do guia, recompensas, selo do canal, `overlay-menu.scss` (visual comum dos menus rápidos de regex e macros), `hotkey-field` (campo de atalho) e `feature-settings` (painéis de ajustes de cada aba) |
| `shell/` | Menu superior e barra de status |

### GuideEngine (`core/guide-engine.service.ts`)

Avança pelo `areaId` do log: ao entrar na área de destino do passo, vai para o próximo. Regras que evitam desalinhar:

- entrar de novo na **mesma área** (respawn at checkpoint, recarga) nunca avança;
- renascer depois de morrer não conta; a tela de seleção de personagem (login) zera isso e libera voltar de ato;
- personagem em outro ponto da campanha: pula para o ato/passo dele (depois de um login ou ao abrir o app);
- passos puláveis são resincronizados olhando poucas etapas à frente, ignorando cidades e a área do próprio passo.

Há um teste de simulação (motor real com serviços falsos) descrito em [STATUS.md](STATUS.md).

### Config (`core/config.service.ts`)

`CONFIG_VERSION` sobe quando um padrão muda; as migrações ficam em `load()`. Versão 7: interesse do Map-info em 3 estrelas.

## Dados (`public/data/`)

| Arquivo | Origem |
| --- | --- |
| `guide.json` | Guia da campanha (autoral): passos, `optionals` (com `area` opcional), `rewards` |
| `campaign-bonuses.json` | Bônus permanentes da campanha (autoral, conferido com o poe2db): onde e como pegar; alimenta a aba Recompensas. Gerado por script a partir de `areas.json` |
| `areas.json`, `gems.json` | Derivados do Exile-UI (MIT; PoB e poedb) |
| `quests.json`, `names-pt.json` | poedb (recompensas oficiais e nomes em português) |
| `map-mods.json` | Padrões dos modificadores de waystone (poe2db) |

Scripts de importação em `scripts/` (`node scripts/import-*.mjs`).

## Idioma do jogo e escala de texto

- `ui.gameNames` (`en` | `pt`) é o **idioma do jogo**; `ui.lang` é o idioma da interface. Os dois são independentes.
- `DataService.gameName(en, kind?)` devolve o nome do jogo no idioma escolhido (dados em `public/data/names-pt.json`);
  `DataService.term(chave)` devolve raridades, estados e categorias (`core/game-terms.ts`); `MapInfoService.label(id)` devolve o
  modificador de mapa (inglês oficial ou rótulo pt-BR); `DataService.localize(texto)` troca nomes do jogo dentro de texto livre
  (guia, guias) quando o idioma do jogo é português.
- `shared/select.component.ts` (`app-select`) é a caixa de seleção do app (ordem alfabética por padrão, teclado, painel próprio).
- Escala de texto: tokens `--fs-*` em `src/styles.scss`; na janela principal o `html` tem fonte fluida (`clamp`), então tudo em `rem`
  acompanha a largura da janela. Overlays marcam `body.hud-mode` e usam px.

## Build e publicação

- `npm run dev`: Angular + Electron com recarga. `npm run dist`: EXEs em `release/`.
- Releases: ver "Como publicar" em [REGRAS.md](REGRAS.md). `scripts/publish-release.ps1` faz a varredura de privacidade e envia os EXEs.
- Testes visuais: variáveis `GDE_SNAPSHOT_DIR`, `GDE_SNAPSHOT_ROUTES`, `GDE_SNAPSHOT_ITEM`, `GDE_SNAPSHOT_MACROS`,
  `GDE_SNAPSHOT_REGEX`, `GDE_USER_DATA` (pasta de dados separada) e `GDE_FAKE_LIVE` capturam as janelas em PNG sem mexer na config real.

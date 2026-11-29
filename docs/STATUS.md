# Estado do projeto

Última atualização: 29/11/2026 · versão **0.5.3** (notas em [releases/v0.5.3.md](releases/v0.5.3.md)); última Release publicada: **v0.5.3**

> 0.4.10: o painel da Campanha usa `public/art/ato-N.webp` (1–4 e interlúdios 5–7; o endgame, ato 8 só nos dados, reaproveita o ato-7). Guia para gerar
> as imagens em [ARTE_PROMPTS.md](ARTE_PROMPTS.md); regras da GGG resumidas em [POLITICAS_GGG.md](POLITICAS_GGG.md). A arte dos interlúdios
> parece captura do jogo e deve ser trocada por arte original.

Este arquivo é o ponto de partida para retomar o trabalho (inclusive num chat novo). Atualize-o a cada entrega.
Outros documentos: [README](../README.md) (o que o app faz) · [ARQUITETURA](ARQUITETURA.md) (como o código é organizado) ·
[REGRAS](REGRAS.md) (privacidade, git, anti-cheat, como trabalhar) · [SEGURANCA](SEGURANCA.md) · [PRIVACIDADE](PRIVACIDADE.md) ·
[TWITCH_STATUS](TWITCH_STATUS.md) · `docs/releases/` (notas de cada versão).

> 0.4.16: a janela da omnikey (CapsLock) deixou de inspecionar itens e passou a mostrar 4 botões grandes: Wiki, PoE2DB, Modificadores e Craft of Exile (abre já com o item, pelo parâmetro `eimport`, testado no site). Waystones continuam abrindo o painel de map-info.

> 0.4.17: alarme com overlay por cima do jogo (arrastar, pausar, parar, reiniciar, fechar no X), notas fixas no jogo (alfinete na nota) e ícones na tabela de preços (Ferramentas). Janelas novas: `widget/alarm` e `widget/note` (`electron/main.cjs`, `core/widget-sync.service.ts`). Posições salvas em `widgets.json`.

> 0.4.18: Ferramentas redesenhada (4 cartões: Alarmes, Notas, Economia, Trocas). Alarmes: relógio com seletor de tempo, alarmes ativos e cronômetro em cartões separados, Meus alarmes (salvos, com ícone). Notas viraram o diário: modelos (objetivos da liga, upgrades da build, farm, crafting), objetivos com progresso e overlay no jogo com marcação direta. Visual dos overlays igual aos mockups.

> Reorganização das abas: Profit Calculator, Craft e Macros agora ficam dentro de **Ferramentas**; **Economia** (preços do poe.ninja) virou aba própria. Abertura do app: só o estandarte, ~1,5 s.

> Em desenvolvimento (após a v0.5.0, sem número): **Ferramentas** com menu lateral (Macros, Craft, Profit Calculator, Alarmes, Notas, Trocas) e **Economia** redesenhada (categorias laterais, favoritos, ordenação por coluna, mini-gráficos e gráfico de 7 dias, painel de detalhes com link para o poe.ninja, conversor de moedas, seletor de liga). Ícones vêm do próprio poe.ninja.

> Em desenvolvimento (após a v0.5.0, sem número): aba **Mapas** refeita em torno de três perguntas (posso fazer? vale a pena? como achar vários?): cartões Meus critérios (só os modificadores que o jogador configurou, com Adicionar e catálogo completo recolhido), Busca rápida (dois critérios independentes, excluir perigosos e encontrar interessantes, sem os modos Evitar/Encontrar/Combinar; regex escondida por padrão), Atlas e Configurações (estratégias de farm prontas, perfis, overlay). Overlay do waystone em formato de veredito (recomendado / atenção / rejeitado). Caixa de seleção própria (`shared/select.component.ts`, ordem alfabética) em todo o app. Economia: a busca olha todas as categorias.

> Em desenvolvimento (após a v0.5.0, sem número): aba **Guias** (biblioteca + leitor com capítulos, em `pages/guides/`, conteúdo em `core/guides/`). Primeiro guia: **Craft básico**, escrito a partir das páginas do PoE2DB em 28/11/2026 (rarezas, Transmutation/Augmentation, Regal/Alchemy/Essências, Exalted/Chaos/Annulment/Divine, Omens, soquetes, runas, qualidade), com cartões antes→depois, árvore de decisão e o **Simulador de craft** (didático). Ícones das currencies vêm do poe.ninja. Para criar outro guia: adicionar um `Guide` em `core/guides/` e incluí-lo em `GUIDES`. Rever o conteúdo a cada patch.

> Em desenvolvimento (após a v0.5.0, sem número): **nomes do jogo seguem o idioma do jogo em todo o app** (modificadores de mapa, buscas e grupos do Regex, raridades, categorias da Economia, nomes de currencies nos guias e na oficina), com 343 nomes oficiais em português novos do PoE2DB (currencies, essências, presságios, runas, núcleos d'alma); layout responsivo (texto fluido e páginas sem largura máxima) e **escala única de tamanhos de fonte**. Pendente: texto oficial em português dos modificadores de mapa; o parser/regex assumem o cliente do jogo em inglês.

> Em desenvolvimento (após a v0.5.0, sem número): correção do item que ficava "fixo" no jogo depois da omnikey (a soltura do Alt era imediata e o jogo a ignorava: agora há scancode, soltura atrasada, sem sobreposição e com soltura de segurança; **confirmado pelo autor no jogo: o Alt preso sumiu**). Mapas: a aba Atlas virou **Histórico** (tempo e mortes por mapa, lido do Client.txt). Campanha: Ajustes à direita, como no Regex. Guias: biblioteca em duas colunas. Mapas: barra de abas no padrão Regex/Campanha (Ajustes à direita), critérios perigosos/desejados lado a lado, novos padrões (perigosos: Temporal Chains e modificadores desconhecidos; desejados: Quantidade 3★, Raridade do item 2★, Raridade dos monstros 2★), caveira simples no lugar de caveira com ossos, e overlay do waystone em 4 categorias (Bom / Risco baixo / médio / alto) mostrando só "Waystone Tier N" + Corrupted.

> 0.5.2, OBS sem imagens: **todos** os overlays (HUD, timer, notas, item, macros, regex) e o **app aberto por cima do jogo** são desenhados pelo próprio OBS. Overlays: o servidor local serve o app (`/app/`) e repassa os mesmos dados que as janelas recebem (`send()` em `main.cjs` → `obs.publish`, SSE `ov`); o `shim` do `obs-server.cjs` simula `window.exilado`. App aberto: a janela principal grava o próprio DOM com **rrweb** (`core/obs-app-view.service.ts`, só sob demanda) e a página do OBS reproduz ao vivo (`electron/vendor/rrweb.min.js`, cópia de `node_modules/rrweb/dist`). Links por overlay (`?only=hud|alarm|note|main`) ou tela inteira. Opção **Desenhar o app sem a placa de vídeo** em Configurações → Comportamento. Testado numa janela de teste; o autor confirmou que ficou fluido no OBS real.

> 0.5.3:
> - **Overlays de alarme e notas** com o mesmo padrão do HUD: quadradinho de arrastar + X (a faixa de cima não arrasta mais). O alarme fechado no X volta pelo botão **Mostrar no jogo** (Ferramentas → Alarmes) ou pela caixa do rodapé.
> - **Regex** nos novos layouts: *Criar* em 3 colunas (Equipamentos · Modificadores com busca · Resumo, com Copiar Regex, nome sugerido, Salvar e estrela = salvar como favorito do F6; confirmação no próprio botão, sem limpar a seleção), *Biblioteca* em lista (40%) + painel de detalhes fixo (60%) com **Personalizar** (abre o construtor preenchido; `sel` em `core/regex-library.ts`) e *Meus RegEx* com Acesso rápido (arrastar, ▲▼), Demais buscas, Filtros por categoria, Exportar/Importar. Biblioteca: saíram Mana máxima e Spirit; entraram Dagger, Sword, Axe, Claw, Flail, Talisman, Trap, Mace 2H, dano físico/elemental adicional, vel. de ataque/conjuração, resistência a caos e +nível de feitiços (textos gerados por `buildVendorRegex`).
> - **Checagem de preço** (mais perto do Exiled Exchange 2): chips editáveis com mín–máx (nível do item, qualidade, **soquetes** `rune_sockets`, nível exigido ≤, nível da gema, tier), raridade (exata / não único / desligada), sem espelhados, sem santificados, filtros de **anunciado há** e **preço em**, **prévia do item ao passar o mouse** numa linha (janela `price-tip` ao lado, sem receber o mouse; `core/price/price-tip.ts`), total da pilha e mini-gráfico de 7 dias (poe.ninja) na referência de moedas. Campo numérico reutilizável em `price/num-field.component.ts`. Também: **editor de runas** (simula encaixar runa/núcleo d'alma/ídolo nos soquetes vazios; dados em `public/data/augments.json`, gerados por `scripts/import-ee2-augments.mjs` a partir dos dados do Exiled Exchange 2, MIT), **anoint** ("Allocates X" vira filtro com opção; formato da linha ainda não conferido no jogo) e **parecidos** (itens de valor próximo no poe.ninja; o do Exiled Exchange 2 usa um servidor do autor, que não usamos). Corrigido: modificadores dos anúncios apareciam como "object Object" (o site devolve objetos; agora com tier). Também: **resolver de únicos não identificados** (lista os únicos da base, a partir dos dados do site; clicar busca o escolhido), **simulador de qualidade** (recalcula armadura/evasão/escudo de energia e dano físico por segundo para outra qualidade, descontando os % aumentados do item) e **estimativa para raros** (mediana e faixa dos anúncios mais baratos que batem com os filtros, em Divine; calculada localmente, não usa o poeprices.info, que não suporta PoE 2 e receberia o texto do item). Regex › Criar: cada coluna rola sozinha. Depois: colunas do Criar ocupam a altura toda; preço com coluna **DPS** (armas), tempo em minutos/horas/dias/**meses**, **olho** para ver a prévia do item, linhas alternadas e layout mais arejado, conta com nome completo ao passar o mouse, roda do mouse de 1 em 1.

> 0.5.3, Mapas: aba **Perfis** simplificada em duas colunas (Perfis de risco · Perfis de farm: lista com o ativo destacado, + Novo, Importar · Exportar · Gerenciar com renomear/apagar), sem as estratégias de farm no topo; **Meus critérios** ganhou os seletores PERFIL DE RISCO e PERFIL DE FARM dentro de cada coluna. Nomes padronizados: Perfil de build → **Perfil de risco**, Modificadores perigosos → **Evitar modificadores**, desejados → **Procurar modificadores**, Excluir/Encontrar mapas → **Evitar/Procurar mapas**, "O que sua busca vai encontrar" → **Resumo da busca**. Não feito: combinar os dois perfis em um único seletor "Jogando de…" (o RegEx já combina risco + farm ativos).

> Em desenvolvimento (após a 0.5.3, branch `feature/waystone-trade`): **Buscar no Trade** em Mapas → Busca rápida. Abre no navegador a busca de waystones do site de trade (`/trade2/search/poe2/{liga}?q={json}`), sem chamar a API de busca. Mods a evitar (`not`) e a procurar (`count` ≥ 1 ou `and`) vêm dos critérios; raridade do item, pack size e drop chance com estrela viram `map_iir`/`map_packsize`/`map_bonus` com o mínimo do perfil; novo cartão **Filtros do Trade** (liga, tier, raridade, corrompido, delírio, preço em Exalted/Divine). Código: `core/waystone-trade.ts` (puro, com testes em `waystone-trade.spec.ts`, `npm test` com vitest) e `core/waystone-trade.service.ts`. Mods → IDs pelo texto normalizado (também less↔more e reduced↔increased): 35 de 35 mods atuais acharam ID em 29/11/2026; os que faltarem vão para o `debug.log` e aparecem como aviso. Stats do site agora são atualizados no máximo 1x por dia (antes 12 h) e, com o site fora, o app usa o cache antigo (ligas também têm cache em disco). Item Quantity, Monster Rarity e Monster Effectiveness não têm filtro no trade e ficam de fora (com aviso). Falta conferir num navegador de verdade (o site pede verificação do Cloudflare).

## Para retomar rápido

1. **O código da 0.4.8 está no GitHub (`main`), mas a última Release com EXEs é a 0.4.3** ([releases/v0.4.3.md](releases/v0.4.3.md)).
   Falta escrever `docs/releases/v0.4.8.md` e rodar `publish-release.ps1` quando o autor mandar. A 0.4.8 reúne: Configurações com menu
   lateral, visual padronizado, **checagem de preço** (modelo Exiled Exchange 2) e overlays com o 100% antigo = 80%. Para EXEs de
   teste, suba o número da versão (0.4.9...) se o portátil atual estiver aberto.
2. **Subir só quando o autor mandar.** Fluxo: varredura de privacidade → commit (identidade `zahduk`, termina com a linha
   `Co-Authored-By` pedida pelo ambiente) → `git push origin main` → `scripts/publish-release.ps1 -Tag vX.Y.Z -NotesFile docs/releases/vX.Y.Z.md`
   (envia o portátil e o instalador; o script envia uma cópia, então funciona mesmo com o EXE aberto). Detalhes em [REGRAS](REGRAS.md).
3. **EXE de teste**: `npm run dist:teste` gera em `release-teste/` sem mexer na versão. **Não suba o número da versão a cada teste**:
   só quando o autor pedir uma versão. A última Release publicada é a **v0.5.3**.
4. **Testar sem tocar na config real**: `GDE_USER_DATA=<pasta> GDE_SNAPSHOT_DIR=<pasta> GDE_SNAPSHOT_ROUTES=campanha,regex npx electron .`
   captura as janelas em PNG (ver [ARQUITETURA](ARQUITETURA.md)). Há também uma simulação do `GuideEngine` (serviços falsos) usada
   para validar respawn, troca de personagem e sincronização; os cenários estão descritos em "Guia" abaixo.
5. **Nada foi testado dentro do jogo** desde a 0.3.8 (a checagem de preço foi validada só com buscas reais fora do jogo e capturas). Lista do que o autor precisa conferir logo abaixo.

## Falta o autor testar no jogo

- **Pós-0.5.2:** prévia do anúncio ao passar o mouse (posição ao lado da janela de preço, sem piscar), filtros novos de preço (soquetes, raridade, anunciado, moeda), grip/X dos overlays de alarme e notas no jogo, reabrir alarme, novas telas do Regex.
- **Checagem de preço:** os dois atalhos (Ctrl+D fecha sozinho, Ctrl+Alt+D fixa), onde a janela abre (ao lado do painel do jogo), segurar Ctrl
  mantendo aberta, duplo clique nos campos de número (foco volta ao jogo no Enter), se o personagem ainda anda ao usar o atalho, se o
  "Aguarde N s" sumiu depois da correção dos limites, tamanho dos overlays no novo 100%.
- Engasgo do HUD ao passar o mouse/arrastar (a causa provável, o `forward` do mouse, foi trocada por teste de posição).
- "Respawn at checkpoint" não avançar a missão; trocar de personagem (inclusive logo depois de morrer) atualizar o passo.
- Opcional com área própria (Mud Burrow, Venom Crypts, Azak Bog, Molten Vault) virando o objetivo do HUD e voltando ao sair.
- Menu rápido de regex (F6) perto do vendedor: lista compacta, submenu de buscas com mais de uma variação, Ctrl+F e Ctrl+V no campo de busca.
- Menu de macros (F3) no novo visual; hideout rápido (F5).
- Popup do waystone com caveiras e estrelas; busca de waystones no stash.
- Link do OBS (espelho das janelas do Guia) — o autor já testou a versão 0.3.5 e funcionou; falta conferir lag com o HUD novo.
- Campanha nova (progressão, recompensas, desempenho) com um personagem de verdade; recompensas marcadas pelo progresso.

## Migração dos módulos do Exile-UI (só PoE2)

| Módulo do Exile-UI | Situação | Onde está aqui |
| --- | --- | --- |
| Act-Tracker (guia, areaIDs, condições) | ✅ Migrado (guia próprio) | `GuideEngine`, `public/data/guide.json` |
| Leitura do Client.txt | ✅ Migrado | `electron/log-watcher.cjs`, `LogWatcherService` |
| Timer da campanha + CSV | ✅ Migrado e ampliado | `TimerService` |
| Indicador de nível da área | ✅ Migrado (fórmula do PoE2) | `LevelService` |
| Search-strings | ✅ Reescrito sem leitura de tela | Aba **Regex** |
| Item info (item-checker) | 🟡 Parcial: tiers, faixas, rolagem, prefixos/sufixos, links | `item-parser.ts`, `#/item` |
| Omnikey | 🟡 Parcial: só item info | `electron/main.cjs` |
| Map-info | ✅ Migrado e redesenhado (caveiras/estrelas) | aba **Mapas**, `map-info.service.ts` |
| Chat macros | ✅ Migrado e redesenhado | aba **Macros**, `#/macros` |
| (extra) Checagem de preço, modelo Exiled Exchange 2 | ✅ Primeira versão | `electron/trade.cjs`, `core/price/`, `price/` |
| Alarme/timer (contagem regressiva e cronômetro, com som) | ✅ 0.4.12 (falta testar no jogo) | aba **Ferramentas**, `tools.service.ts`; alarmes aparecem no rodapé do HUD |
| Bloco de notas | ✅ 0.4.12 | aba **Ferramentas → Notas** (salva em localStorage). Notas fixas na tela: não feitas |
| Statlas (atlas: mapas, chefes e estatísticas) | ✅ 0.4.13 sem OCR (falta testar no jogo) | aba **Mapas → Atlas**, `map-tracker.service.ts`, `public/data/atlas-maps.json`. Escolhe o mapa na lista ou segue o mapa atual (Client.txt); tempo e mortes por passada. Imagens de layout/chefe são opcionais (`public/atlas/<id>.webp`, `boss-<nome>.webp`) e **não** foram copiadas do Exile-UI (arte do jogo). Sem contagem de kills |
| Vaal Street (exchange e async trade) | ✅ Versão sem tela (0.4.14) | **Ferramentas → Trocas**: calculadora de razão e diário de compras/vendas com saldo, tudo preenchido à mão. Sem log automático nem repreço (dependiam de ler a tela) |
| Rune-Ninja e Stash-Ninja (preços sobre a tela) | ✅ Alternativa sem tela (0.4.14) | **Ferramentas → Preços**: tabela do poe.ninja por categoria (moedas, runas, núcleos de alma, essências...) em Divine/Exalted, com variação de 7 dias. O overlay sobre o inventário/stash não é feito (exigiria ler a tela) |
| Act-decoder, cheat sheets, map tracker, anoints, sanctum, lootfilter, seed-explorer, TLDR | ⬜ Não iniciado | — |
| Geartracker, PoB import, árvore de passivas | ⬜ Fora do escopo atual | — |

## O que existe hoje (visão por aba)

- **Campanha** (uma aba, quatro visões): *Progressão* (rota do ato + objetivo atual com a paisagem ao fundo, faixa de
  progresso por ato e cronômetro), *Recompensas* (32 bônus permanentes: 24 pontos passivos, 100 Spirit, resistências, vida/mana,
  escolhas e utilidades; dados em `public/data/campaign-bonuses.json`), *Desempenho* (cronômetro, tempos por ato, comparação com o
  melhor registro, CSV) e *Ajustes* (guia, cronômetro, HUD e atalhos de navegação).
- **Regex**: *Criar* (tudo visível em três painéis com ícones + resumo fixo à direita, "Marcar todas/Limpar" por grupo, classes de
  item incluindo espadas, machados e armadilhas), *Biblioteca* (linhas compactas), *Meus RegEx* (Acesso rápido na ordem do F6 e
  demais buscas), *Ajustes* (tecla F6, só favoritas, fechar depois de escolher, lembrar a última, colar no campo de busca).
- **Mapas**: *Classificação* (3 caveiras de perigo, 3 estrelas de interesse, mínimos), *Busca de waystones*, *Perfis e overlay*
  (perfis de build e de farm, opções do overlay e **Item info/omnikey**).
- **Macros**: atalhos F3/F5, lista com ícone/descrição/comando e edição por linha, prévia do menu do jogo.
- **Preço** (sem aba própria): atalhos Ctrl+D / Ctrl+Alt+D, janela `#/price`; ajustes em Configurações → Preço. Ver a seção "Checagem de preço" abaixo.
- **Configurações** (menu lateral, linhas compactas): Aparência e idioma · Integração com o jogo (log, personagem) · Atalhos (todos,
  os mesmos das abas) · Overlays (tamanho dos overlays e liga/desliga de HUD, item e waystone) · Transmissão (OBS) · Comportamento
  (ESC, bandeja, atualizações) · Sobre e créditos. O selo do canal no rodapé é fixo (sem opção).
- **Overlays**: HUD (com dica do vendedor, opcional por área, recompensas de chefes), popup de item/waystone, menu de macros e menu
  rápido de regex (mesmo visual, sempre junto ao mouse), espelho do OBS.
- **Janela por cima do jogo**: segurar ESC abre o Guia sem pausar; app na bandeja; atualizador pelo GitHub; selo da live (Twitch/YouTube).

## Checagem de preço (novo, não publicado)

Modelo do Exiled Exchange 2 (estudo em [ESTUDO_PRICE_CHECK.md](ESTUDO_PRICE_CHECK.md)).
- **Atalhos (editáveis em Configurações → Preço e Atalhos):** *fecha sozinho* (padrão Ctrl+D: fecha ao afastar o mouse; segurar o modificador mantém aberta) e *sem fechar sozinho* (padrão Ctrl+Alt+D: fecha com Esc, × ou clique fora).
- **Janela:** abre ao lado do painel do jogo, do lado oposto ao cursor (fórmula do EE2: painel = 986/1600 da altura), 460 px a 1080p, sem roubar o foco do jogo (só pega o teclado ao clicar num campo de número e devolve o foco ao jogo no Enter).
- **Entrada da tecla (igual ao EE2):** solta as teclas do atalho, aperta só os modificadores que faltam (Ctrl+Alt) e toca C, soltando 10 ms depois; atalhos registrados a cada 150 ms conforme o foco do jogo; a leitura da área de transferência roda a cada 40 ms enquanto espera o item.
- **Faixa de cima (EE2):** vem por categoria ("Categoria: Amulet"); clicar troca para a base ("Gold Amulet") e de volta. Corrompido à direita (clique alterna). Até 20 anúncios, sem "mostrar mais" (o EE2 também não tem). Waystone: só "Waystone (Tier N)", sem nome nem iLvl. Tiers: T1 amarelo cheio, T2 verde, T3 dourado simples.
- **Mods padrão (EE2):** nenhum mod vem marcado; só os pseudo-mods (resistência elemental, resistência a caos, vida), defesa pura/DPS elemental alto e, em waystones, raridade do item e dos monstros. Mods somados ficam em "Ocultos". Únicos com até 3 mods: todos marcados.
- **Velocidade:** dados do site, liga e câmbio são aquecidos 4 s depois de abrir o app; busca + 2 páginas de anúncios em paralelo (~0,6 s com tudo quente); limites iniciais de taxa iguais aos que o site informa.
- **Limites de taxa:** cada regra do servidor tem a própria lista de pedidos (como o RateLimiter do EE2). Antes, uma lista única fazia os pedidos que o servidor já contava na janela de 6 h parecerem "de agora" e bloqueava por minutos ("Aguarde 171 s").
- **Foco:** a janela nunca rouba o foco do jogo: sem `<select>` nativo (lista própria), números ajustados com a roda do mouse (Shift = 10) e duplo clique para digitar (aí o foco volta ao jogo no Enter); rede de segurança devolve o foco ao jogo se ele for perdido logo depois de abrir a janela.
- **Tamanho dos overlays:** o 100% agora é o que antes era 80% (`BASE_SCALE` em `main.cjs`; config versão 8 converte a escala antiga ÷ 0,8).
- **Processo principal:** `electron/trade.cjs` (hosts `www.pathofexile.com` e `poe.ninja`; limites `X-Rate-Limit-*`; cache de 5 min; dados em disco por 12 h). **Angular:** `core/price/` e `price/price-check.component`.
- **Testado** (EXE de teste, sem o jogo): buscas reais de anel, amuleto, waystone, único, gema e moeda, com capturas. **Falta testar no jogo:** os dois atalhos, abertura da janela, fechar sozinho/segurar Ctrl, digitar nos campos e voltar ao jogo.
- **Limitações:** texto do item só em inglês; sem login/ligas privadas; sem anoint (Allocates), editor de runas nem previsão de raros. Prévia do anúncio, soquetes e demais filtros: ver o primeiro bloco "Em desenvolvimento (após a 0.5.2)".

## Guia (regras do `GuideEngine`)

- Avança só ao entrar na área de destino do passo. Entrar de novo na **mesma área** (respawn, recarga) nunca avança.
- Depois da morte, a primeira área é o renascimento e não conta; a seleção de personagem (login) zera isso e libera voltar de ato.
- Outro personagem: pula para o ato/passo dele depois de um login ou ao abrir o app. Sincroniza poucas etapas à frente, ignorando
  cidades e a área do próprio passo.
- Dados: Atos 1–4 e Interlúdios 1–3 sem selo de rascunho (rota conferida com o poe2db, sem teste em jogo). Os Interlúdios ganharam
  os chefes de cada área; o poe2db não lista as missões deles. O "Act 5" (Oriath) do poe2db não tem lista de áreas/IDs e fica de fora.

## Limitações conhecidas

- Atalhos globais não aceitam botões do mouse (limitação do Electron).
- Item info ainda não mostra nível de item necessário por tier nem preço.
- Map-info: modificadores novos do jogo aparecem como "não reconhecidos" até o `map-mods.json` ser atualizado.
- O texto do item é lido no formato em inglês (cliente do jogo em inglês).
- Tradução PT dos textos dos modificadores não existe (o poe2db os carrega por JavaScript).
- O guia da campanha e as recompensas permanentes só existem em português.
- Os nomes das classes de item da Regex vêm da lista que o Exile-UI usa para o texto copiado do jogo; se algum padrão não casar no
  vendedor, ajustar em `src/app/core/vendor-regex.ts`.
- O EXE não é assinado (aviso do SmartScreen); o autor envia cada versão à Microsoft.
- `poe.ninja` aparece nos créditos como fonte do futuro Profit Calculator; ainda não é usado.

## Próximos passos (ordem sugerida)

0a. **Checagem de preço, próximas fases:** marcar enchants/anoints ("Allocates ..." com preço dos óleos, como o EE2), editor de runas, histórico de preço, ligas privadas (login), texto do item em português, atalho extra de wiki.

0. **Checagem de preço**: primeira versão pronta (ver seção acima); estudo do Exiled Exchange 2 em [ESTUDO_PRICE_CHECK.md](ESTUDO_PRICE_CHECK.md) (referência clonada em
   `_referencia\Exiled-Exchange-2`, fora do projeto). Falta o autor decidir escopo da 1ª fase e fonte de preços (ver seção 7 do estudo).

1. Corrigir o que aparecer nos testes da 0.4.3 no jogo.
2. **Coleções de regex por build**: trocar a coleção muda as favoritas do F6 e da Campanha (ideia do wireframe; fora das versões atuais).
3. **Profit Calculator** e **Craft**: hoje só abas "em breve" (o autor ainda não definiu o que cada uma faz).
4. **Atos 5 e 6** do poe2db, quando o jogo trouxer áreas e IDs.
5. **Minor QoL tools** do `qol tools.ahk` (alarme/timer, notas...).
6. Aplicar o visual novo (linhas compactas, ícones) a outras páginas, se o autor aprovar.

## Histórico de entregas

- **0.4.8** (no GitHub, sem Release): checagem de preço, ajustes finos da janela (faixa categoria/base, Trade em destaque, tiers T1 amarelo
  / T2 verde / T3 dourado, waystone sem nome nem iLvl, até 20 anúncios), correção dos limites de taxa por regra, foco do jogo preservado, overlays
  100% = antigo 80% (config v8). Junto, o que estava em 0.4.4 abaixo.
- **0.4.4 (agrupada na 0.4.8)**: Configurações refeitas com menu lateral e textos curtos; padrão visual único para telas de
  ajustes (`.set-row`, `.set-label`, `.set-ctrl`, `.set-group` em `styles.scss`), usado também em Campanha/Regex/Mapas › Ajustes;
  abas internas únicas (`.subtabs`, com ícones, em Campanha/Regex/Mapas) e margem lateral única (`--page-x`); textos do HUD e dos
  menus mais claros; escala de texto (`--fs-*`) e texto secundário mais claro; opção do selo do canal removida; "Tamanho dos overlays" saiu da
  Campanha e foi para Configurações › Overlays.

- **0.4.3** (publicada; inclui 0.3.9 a 0.4.3)
  - Campanha e Atos unificadas; Progressão em duas colunas com a paisagem do ato e faixa de progresso; Recompensas com os 32 bônus; Desempenho com fontes maiores.
  - Títulos repetidos removidos das páginas.
  - Regex "Criar" refeita (tudo visível, ícones, espadas/machados/armadilhas, "Marcar todas"); "Meus RegEx".
  - Menu rápido de regex só no estilo compacto, maior e sempre no mouse; menu de macros no mesmo padrão; aba Macros refeita.
  - Ajustes de cada função nas próprias abas; Configurações só com o geral; Segurança e Sobre reescritos.
- **0.3.8** (publicada): Map-info com caveiras/estrelas e abas; Regex minimalista; menu rápido F6; respawn e troca de personagem; opcional por área; dica do vendedor e recompensas de chefes no HUD; HUD sem `forward`; tamanho do texto do app; `publish-release.ps1` envia cópia do EXE.
- **0.3.5**: link do OBS que espelha as janelas do Guia (servidor local em 127.0.0.1 com chave).
- **0.3.4**: guia sem rascunho (Ato 4 e Interlúdios com chefes).
- **0.3.3**: abas Profit Calculator e Craft ("em breve"); selo Twitch/YouTube no rodapé; sem SignPath (o autor envia os EXEs à Microsoft); `release.yml` é só build manual de conferência.
- **0.3.2**: layout com navegação no topo; HUD e popups escalam com a resolução; segurar ESC abre o Guia; ícone na bandeja; atalhos padrão F5/F3.
- **0.3.0**: regex de vendedor; recompensas oficiais das missões (poe2db); morte não avança o guia.
- **0.2.0**: atualizador automático; chat macros; idioma do app e nomes do jogo (EN/PT).
- **0.1.0**: Act Tracker, HUD, cronômetro e CSV; Regex; Item info com omnikey; Map-info.

# Regras do projeto

Valem para qualquer pessoa (ou IA) que contribua com o Guia do Exilado.

> A documentação interna (status, arquitetura, notas de versão, estudos) fica só na máquina do autor; links daqui para esses arquivos não abrem no GitHub.

## 1. Privacidade do autor

- O projeto é publicado sob o nome criativo **Zahduk**.
- **Nunca** colocar nome real, e-mail pessoal, caminhos de pasta do usuário (`C:\Users\...`)
  ou qualquer dado pessoal em código, commits, issues, releases ou documentação.
- Commits usam a identidade local do repositório (`git config user.name "Zahduk"` e um
  e-mail `noreply` do GitHub). Não use a identidade global da máquina.
- Antes de cada push ou release, procure por dados pessoais nos arquivos e no `app.asar`.
- Logs de diagnóstico não guardam títulos de janelas nem conteúdo da área de transferência
  além da primeira linha de um item do jogo.

## 1.1 Git e releases

- Commit e push **só quando o autor autorizar**: o trabalho fica local e sobe em lotes, sem encher o histórico.
- **Mensagem de commit:** mostrar ao autor antes e esperar o ok; em letra minúscula, informal e com pouca informação (título e uma frase por linha, sem marcadores), sem `Co-Authored-By`.
- **Markdown no GitHub:** só `README.md`, `NOTICE.md`, `docs/REGRAS.md`, `docs/SEGURANCA.md`, `docs/POLITICAS_GGG.md` e `docs/PRIVACIDADE.md`.
- Todo push vem com um **Release no GitHub** contendo o EXE pronto (portátil + instalador), para quem só quer baixar e usar.
- **Como publicar**: atualizar `package.json` e `docs/releases/vX.Y.Z.md`, rodar `npm run dist`, commitar, `git push origin main` e `scripts/publish-release.ps1 -Tag vX.Y.Z -NotesFile docs/releases/vX.Y.Z.md` (faz a varredura de privacidade e envia os EXEs). O workflow `release.yml` é só uma conferência manual do build.
- Sem assinatura de código por enquanto: cada versão é enviada à Microsoft (SmartScreen) pelo autor.

## 2. Anti-cheat e política da GGG

Detalhes em [SEGURANCA.md](SEGURANCA.md). Resumo:

- Pode: ler o `Client.txt`, ler a área de transferência, ver qual janela está em primeiro plano,
  desenhar janelas próprias por cima do jogo.
- Não pode: ler/escrever memória do jogo, injetar código, capturar a tela/OCR, abrir handle do processo
  do jogo, automatizar ações no servidor.
- Simular teclas só no padrão "uma tecla do jogador = uma ação local" (ex.: omnikey → Ctrl+Alt+C),
  sempre com o PoE2 em primeiro plano, documentado e com um jeito de desligar (opção própria ou atalho em branco).
- Atalhos só ficam registrados com o PoE2 em foco.

## 3. Créditos e licenças

- **Nunca dar crédito a ninguém sem perguntar ao autor antes** (nome de pessoa, projeto, site ou link de "fonte", no app, nos guias ou nos documentos). Os avisos que já existem ficam.
- Manter o aviso de copyright do Exile-UI (MIT, (c) 2022 Lailloken) em [NOTICE.md](../NOTICE.md).
- Creditar fontes de dados: Path of Building, poedb/poe2db, Exile-UI.
- O guia da campanha é autoral. Não copiar guias de terceiros (exile-leveling, guia do u/xebtria, etc.)
  sem permissão explícita.

## 4. Idioma e texto

- **Texto simples e amigável** em toda a interface e nos guias: escrito para quem joga, sem termos técnicos nem explicação de como o app funciona por dentro.
- **Comentários no código em inglês** (decisão do autor, 02/12/2026).
- Interface em **pt-BR e English**: todo texto visível vai em `renderer/src/web/i18n/pt-BR.ts` **e** `en.ts` (mesma chave nos dois, mesmos `{parâmetros}`).
  **Nada de texto fixo em português no código** (template, `confirm()`, mensagem de erro, nome de arquivo exportado): use `i18n.t()`. Datas e números: `i18n.locale()`.
  No processo principal (bandeja, diálogos, erros do trade e do atualizador) use `tr('português', 'English')` de `main/src/app/lang.cjs`.
  Conteúdo escrito (guias, passos da campanha, builds): sempre as duas versões (ver `docs/funcionalidades/guias.md`). **Antes de entregar rode `npm run check:i18n`**: ele falha se faltar chave, guia, passo ou resumo em algum idioma.
  Nomes que o app cria sozinho e ficam gravados na config (macros e buscas iniciais, alarmes prontos) estão em `web/background/default-names.ts` e são traduzidos ao trocar o idioma.
- **Idioma do app × idioma do jogo** (Configurações → Idioma). O idioma do app (pt-BR ou English) vale para a interface: menus,
  botões e explicações. O **idioma do jogo** (padrão: inglês, porque a maioria joga assim) vale para **tudo o que é do jogo**:
  nomes de itens, currencies, gemas, modificadores de mapa e de item, áreas, chefes, classes, raridades e estados (Magic, Rare,
  Corrupted...). Em inglês, mostrar sempre o texto oficial do jogo. Em português, o nome oficial em português do PoE2DB
  (`poe2db.tw/pt/`), caindo para o inglês só quando não existir nome em português.
- **Nunca** decidir o idioma de um nome do jogo por `i18n.lang()`. Use `DataService.gameName()` (itens, áreas, chefes, classes),
  `DataService.term()` (raridades, estados, categorias; `web/background/game-terms.ts`) e `MapInfoService.label()` (modificadores de mapa).
- **Termos do jogo dentro de frases da interface** (decisão do autor, 30/11/2026: tudo que é do jogo segue o idioma do jogo, em todas as telas, mesmo com o app no outro idioma): nas chaves de `i18n` escreva marcadores em vez da palavra. `{g:waystone}`, `{g:essence:pl}`, `{g:rarity.rare:l}` trazem o termo de `web/background/game-terms.ts` (`GAME_TERMS`); `{n:Vaal Orb}` traz o nome oficial de um item (`DataService.gameName`). Formas: `pl` plural, `f` feminino (adjetivos), `l` minúsculas, `u` inicial maiúscula e artigo/preposição com o gênero certo em português (`o`, `um`, `do`, `no`, `ao`, `pelo`), por exemplo `{g:waystone:pl:no:l}` = "nos Waystones" ou "nas pedras-guia". Termo novo: acrescente em `GAME_TERMS` (en, pt, gênero `g`, e `ge` se o gênero em português mudar quando a palavra fica em inglês). Rótulos que são só o termo (abas, selos, categorias) podem usar `DataService.term()`. Texto livre de guia, campanha e builds passa por `DataService.localize()` (nomes de itens e `core/game-text.ts` para os termos).
- **Nomes oficiais**: sempre do PoE2DB (`/us/` e `/pt/`), nunca inventados nem traduzidos por nós. Os dados ficam em
  `renderer/public/data/names-pt.json`, gerados por `dataParser/import-poe2db-names.mjs` e `dataParser/merge-names-extra.mjs` (currencies,
  essências, presságios, runas e núcleos d'alma, a partir de `dataParser/names-pt-extra.txt`). Limite conhecido: os modificadores de
  mapa em português ainda são rótulos curtos nossos (em inglês usam o texto oficial); mods de item vêm do texto copiado do jogo.
- **Ícones e imagens do jogo ficam dentro do app** (decisão do autor, 30/11/2026): moedas, essências, presságios, runas, ossos etc. em `renderer/public/icons/ninja` (`npm run icons`, mapa nome → arquivo em `renderer/public/data/icons.json`, lido pelo `IconsService`) e as imagens das bases do Craft em `renderer/public/icons/bases` (`npm run craft:data`). Para um ícone novo, **procure no `IconsService` antes de pedir à internet**; a internet só entra como reserva para item novo que ainda não foi baixado. Rode `npm run icons` ao trocar de liga/patch.
- Arquivos sempre em **UTF-8 sem BOM**. No Windows PowerShell 5.1, não use `Get-Content`/`Set-Content`
  sem `-Encoding` para editar código: isso corrompe acentos.

## 4b. Tamanho do texto e layout

- **Escala de texto única**: use só os tokens `--fs-xs`, `--fs-sm`, `--fs-md`, `--fs-lg`, `--fs-xl`, `--fs-2xl`, `--fs-3xl` e
  `--fs-display` (definidos em `renderer/src/assets/styles.scss`) para `font-size`. Não escreva tamanhos soltos em rem/px nas páginas.
  Os overlays por cima do jogo (HUD, item, preço, menus, alarmes) usam px e o zoom próprio de cada janela.
- **Janela principal responsiva**: o texto raiz é fluido (`clamp(15px, 8px + 0.68vw, 24px)`: 17px na janela padrão, até 24px
  maximizada) e as páginas **não têm largura máxima fixa**. Colunas laterais usam `rem` e áreas de conteúdo usam `minmax(0, 1fr)`,
  para acompanhar o tamanho da janela e do texto.

## 4c. Pastas do código

- Cada função do app fica em `renderer/src/web/<função>/` (nomes em inglês); `web/background/` e `web/ui/` só para o que várias funções usam.
  O mapa das pastas está em [ARQUITETURA](ARQUITETURA.md).
- Arquivo leva o nome do que faz, sem numeração. Identificadores de guias e builds (nome da pasta em `content/`) não mudam depois de
  publicados: as favoritas dos jogadores dependem deles.

## 5. Design

- Tema escuro, detalhes em cobre/laranja, tipografia serifada (EB Garamond + Cinzel), azul para destaques no HUD.
- Overlays (HUD, item info) priorizam **legibilidade sobre o jogo**: fundo quase preto, texto branco grande,
  destaques em laranja/verde.

## 6. Como testar

- `npm run dev`: interface com recarga. `npm run dist`: gera instalador e portátil em `release/`.
- Teste sem o jogo:
  - Rode o Electron com `GDE_USER_DATA` (pasta de dados separada) e `GDE_SNAPSHOT_DIR`; ele captura as janelas em PNG e fecha.
  - Para simular eventos, escreva linhas num Client.txt falso.
  - `GDE_SNAPSHOT_ITEM` aponta para um texto de item.
- Toda mudança visível ao jogador deve ser conferida em captura antes da entrega.


## 7. Documentos do projeto

O índice completo ("Onde está cada coisa") fica no topo do [STATUS.md](STATUS.md). Resumo:

- [README.md](../README.md): o que o app faz e como usar. [ARQUITETURA.md](ARQUITETURA.md): como o código é organizado.
- [STATUS.md](STATUS.md): estado atual, bugs e próximos passos (**curto, até ~70 linhas**; o resto tem arquivo próprio).
- `funcionalidades/`: [visao-por-aba](funcionalidades/visao-por-aba.md), [checagem-preco](funcionalidades/checagem-preco.md),
  [guide-engine](funcionalidades/guide-engine.md), [guias](funcionalidades/guias.md) (inclui como criar um guia e o tom de escrita).
- [TESTES_PENDENTES.md](TESTES_PENDENTES.md), [LIMITACOES.md](LIMITACOES.md), [migracao-exile-ui.md](migracao-exile-ui.md).
- [CHANGELOG.md](CHANGELOG.md) e `releases/` (`vX.Y.Z.md`, `EM_DESENVOLVIMENTO.md`, `NOTAS_TECNICAS_0.4-0.5.md`).
- [SEGURANCA.md](SEGURANCA.md), [PRIVACIDADE.md](PRIVACIDADE.md), [POLITICAS_GGG.md](POLITICAS_GGG.md).
- A seção 9 deste arquivo é a lista para revisar pull requests de fora.
- [TWITCH_STATUS.md](TWITCH_STATUS.md) (selo da live), [ESTUDO_PRICE_CHECK.md](ESTUDO_PRICE_CHECK.md), [ARTE_PROMPTS.md](ARTE_PROMPTS.md),
  [BRIEFING_INICIAL.md](BRIEFING_INICIAL.md) (histórico), [PROPOSTA_ORGANIZACAO_DOCS.md](PROPOSTA_ORGANIZACAO_DOCS.md) (como e por que a documentação foi dividida).

**Ao mexer nos documentos:** mover texto em vez de resumir (resumir apaga decisões); não deixar o STATUS crescer; arquivos pequenos
demais que ninguém abre sozinhos devem ficar juntos; depois de mover, conferir os links.

## 8. Como trabalhar neste projeto (para qualquer chat ou IA)

- **Idioma**: responder sempre em português do Brasil; textos do app em pt-BR (inglês também, nas chaves de `i18n`).
- **Não subir nada ao GitHub sem o autor pedir.** Mudanças ficam locais (commit e Release: seção 1.1).
- **Antes de implementar mudanças grandes**, olhar as imagens e textos que o autor manda: ele costuma enviar wireframes e pede
  "parecido, não igual" (manter a identidade visual: tema escuro, cobre/laranja, serifada).
- **Dados do jogo**: confirmar no poe2db (ou no que o Exile-UI usa) antes de escrever; não inventar rotas, IDs ou valores. Dizer
  quando algo veio de página resumida e precisa de conferência no jogo.
- **Validar sem o jogo**: capturas das janelas (`GDE_SNAPSHOT_*`, ver ARQUITETURA), simulação do `GuideEngine` e o navegador de
  teste. Dizer claramente o que não foi testado dentro do jogo.
- **Versões**: o número em `package.json` só sobe quando o autor pedir uma versão (ou uma Release). Nunca subir a cada teste.
- **EXE de teste** (só quando o autor pedir): gerar com `npm run dist:teste` (sai em `release-teste/`, ignorado pelo git, sem mudar a versão). Se o portátil de teste
  estiver aberto, o build fica parado esperando o arquivo e mantém o antigo: gerar em `release-teste/atual` (ver a skill `entrega`) ou pedir para fechar. `npm run dist` (pasta `release/`) é só para uma versão pedida pelo autor.
- **Cada aba guarda os próprios ajustes**; Configurações é só para o que é geral do app (exceções: Atalhos reúne todas as teclas e
  Overlays liga/desliga cada overlay, com link para os ajustes da aba).
- **Padrão visual**: telas de ajustes usam as classes `.set-*` de `styles.scss` (título + descrição curta à esquerda, controle à
  direita). Tamanhos de texto pelos tokens `--fs-*`; texto secundário com `var(--muted)`, nunca cores mais escuras que ele.
  Descrições de uma linha, escritas para o jogador (nada de documentação técnica).
- **Após cada entrega**, atualizar [STATUS.md](STATUS.md), [releases/EM_DESENVOLVIMENTO.md](releases/EM_DESENVOLVIMENTO.md),
  [TESTES_PENDENTES.md](TESTES_PENDENTES.md), o README e, se mudar a estrutura, a ARQUITETURA.
- **Conferir o build:** ler o log inteiro do `dist:teste` (não só o fim) e a data dos EXEs gerados; já houve build com erro que deixou o portátil antigo.

## 9. Revisando pull requests de fora (lista para o autor)

Quem não tem permissão no repositório só consegue **propor** (fork + pull request); nada entra sem o autor aceitar. Como o app se atualiza
pelas Releases, o que importa é **ler com atenção antes de aceitar**. Confira, nesta ordem:

1. **Tamanho e assunto:** o que o PR promete bate com o que ele altera? Alterações enormes, arquivos que nada têm a ver ou "limpezas"
   misturadas com funções novas são sinal para pedir que o PR seja dividido.
2. **Arquivos de risco** (olhar linha por linha): `main/src/` (atalhos, teclas, área de transferência, rede, janelas), `scripts/`, `dataParser/`,
   `.github/workflows/`, `package.json` e `package-lock.json` (dependências novas ou trocadas), `electron-builder`/`build`, `cloudflare/`.
3. **Dependências novas:** é realmente necessária? Tem muitos downloads, mantenedor conhecido e licença compatível com a MIT? Não aceitar
   pacote desconhecido só para economizar poucas linhas. Conferir se o `package-lock.json` só mudou o que devia.
4. **Rede e dados:** o PR cria algum acesso à rede, envio de dados ou endereço novo? Só entra se for claro, necessário e declarado em
   [PRIVACIDADE.md](PRIVACIDADE.md) e [SEGURANCA.md](SEGURANCA.md). Nada de telemetria, contas, chaves ou segredos no código.
5. **Regras da GGG** ([POLITICAS_GGG.md](POLITICAS_GGG.md), seção 6): nada que leia memória, injete código, abra o processo do jogo,
   capture a tela ou faça OCR; uma tecla do jogador = uma ação; nada que automatize várias ações por tecla. **Em dúvida, não entra.**
6. **Privacidade do autor** (seção 1): nenhum nome real, e-mail, caminho pessoal (`C:\Users\...`) ou dado de teste pessoal em arquivos,
   capturas ou mensagens de commit.
7. **Créditos e licenças** (seção 3): imagens, textos e dados novos têm origem e licença claras e creditadas; nada copiado de guias de
   terceiros; o aviso do Exile-UI e os créditos continuam.
8. **Padrões do projeto:** textos da interface em pt-BR e inglês (`i18n`), idioma do jogo separado do idioma da interface (seção 4),
   tamanhos de texto só pelos tokens `--fs-*` (4b), visual no padrão (5).
9. **Funciona de verdade:** rodar `npm run build` (e `npm run check:ipc` se mexeu na ponte entre o app e a interface) e abrir o app (ou `dist:teste`). Dizer o que **não** foi testado dentro do jogo.
10. **Workflows de PR de fora:** se o repositório ganhar checagens automáticas, exigir a aprovação do autor antes de rodar o código de
    colaboradores novos (Settings → Actions → General). O robô atual roda só por agenda ou manualmente e não recebe PR.
11. **Tags, Releases e branch `status`:** o PR não pode mexer em tags, Releases ou na branch `status` (ela recebe force push do robô).

Decisão do autor sempre vale: pode pedir mudanças, recusar com educação ou aceitar e ajustar depois. Segurança da conta: manter a
**verificação em duas etapas** ligada no GitHub, porque quem controla a conta controla as Releases que o app baixa.

# Segurança, anti-cheat e política da GGG

O objetivo é que o Guia do Exilado seja tão "passivo" quanto um navegador
aberto ao lado do jogo. Toda função nova precisa seguir as regras abaixo.

## O que o app faz

| Ação | Como | Por que é seguro |
| --- | --- | --- |
| Lê o log do jogo | Lê `logs/Client.txt` ou `LatestClient.txt` do disco, por *polling* a cada 500 ms | É um arquivo de texto que o próprio jogo grava; ferramentas da comunidade fazem isso há anos |
| Sabe se o jogo está em foco | `GetForegroundWindow` + `GetClassNameW` + `GetWindowTextW` (user32), via `koffi` | Só consulta qual janela está na frente (classe `POEWindowClass`). Reconhece o jogo por várias estratégias em ordem: classe+título, título do jogador (`window.gameTitle`), só título, só classe e, por último, o nome do executável (`PathOfExile*.exe`, como o PoE Overlay). Esse último recurso abre o processo **uma vez por janela, só com `PROCESS_QUERY_LIMITED_INFORMATION`** (mesmo direito do Gerenciador de Tarefas: sem ler nem escrever memória), fecha na hora e guarda em cache. **Aviso de administrador (30/11/2026):** com o mesmo handle limitado, abre o *token* do processo do jogo só com `TOKEN_QUERY` e lê um único bit (`TokenElevation`), uma vez por processo, para avisar "o jogo roda como administrador e o Guia não" (nesse caso o Windows não entrega atalhos globais). Não lê memória nem envia nada |
| Detecta AFK | `powerMonitor.getSystemIdleTime()` do Electron | É a inatividade do Windows inteiro, não do jogo |
| Overlays de alarme e notas fixas | Janelinhas sem borda, sempre no topo e sem tirar o foco do jogo; mostram só o que o jogador criou no Guia (nome e tempo do alarme, texto das notas). Arrastam pela alça e fecham no X | Não leem nada do jogo e não enviam teclas. Aparecem só com o PoE2 (ou o Guia) em primeiro plano; alarme tocando aparece sempre |
| Overlay (HUD) | Janela transparente, sempre no topo, `focusable: false`, clique atravessando | É uma janela comum do Windows; não desenha dentro do jogo nem injeta nada |
| Regex/strings | Copia o texto para a área de transferência | Quem cola no jogo (Ctrl+F, Ctrl+V) é o jogador |
| Atalhos do item | Lê a área de transferência quando o jogador copia um item (Ctrl+Alt+C) e mostra 4 botões (Wiki, PoE2DB, modificadores, Craft of Exile) | Só lê texto que o próprio jogador copiou **com o PoE2 em primeiro plano** (cópias feitas em outros programas nunca são lidas; auditoria de 2026-11-29). Ao clicar em Craft of Exile, o texto do item vai na URL (`eimport`) para o site, no navegador do jogador; nada é enviado sem o clique |
| Omnikey (padrão **CapsLock**; pode ser trocada ou desligada) | Uma tecla escolhida pelo jogador gera **um** Ctrl+Alt+C (`keybd_event`), só com o PoE2 em primeiro plano | Copiar o item é uma ação local do cliente, não uma ação no servidor; uma tecla = uma cópia. É o mesmo que o Exile-UI e o Awakened PoE Trade fazem. Quem prefere zero automação desliga a omnikey e usa Ctrl+Alt+C à mão. As teclas são enviadas com scancode, a soltura é atrasada (Alt primeiro, depois Ctrl), a tecla segurada não repete a cópia e há uma soltura de segurança se Ctrl/Alt não estiverem fisicamente apertados (evita o Alt "preso" que fixava a descrição avançada do item no jogo) |
| Checagem de preço (teclas do jogador, padrão **Ctrl+Alt+D** e **Ctrl+D**; só com o PoE2 em foco; pode ser desligada em Configurações → Preço) | Cada aperto gera **um** Ctrl+Alt+C (como a omnikey) para copiar o item; o app então faz **uma busca** no site de trade da GGG (`/api/trade2`) e consulta o poe.ninja | A busca vai ao **site**, não ao servidor do jogo; uma busca por aperto, respeitando os limites `X-Rate-Limit-*` que o site informa (se a espera passar de 1,5 s, o app avisa em vez de enfileirar). Mesmo modelo do Exiled Exchange 2 e do Awakened PoE Trade. Sem busca automática ao passar o mouse |
| Digitar nos campos da janela de preço | Ao clicar num campo de número, a janela de preço pega o teclado e, ao terminar (Enter), o app devolve o foco ao jogo (`SetForegroundWindow` na janela que já estava na frente) | É só trocar a janela em foco, como um Alt+Tab; não envia teclas nem mexe no jogo |
| Chat macros (teclas F3 e F5, editáveis na aba Macros) | Cada escolha do jogador envia **uma** mensagem: Enter, Ctrl+V, Enter (`keybd_event`) com o PoE2 em primeiro plano; a área de transferência é restaurada depois | Uma tecla = uma mensagem no chat, como no Exile-UI. Sem tecla definida, nada é enviado |
| Sussurro ao vendedor (botão de balão na lista da checagem de preço) | Cada **clique** do jogador envia **uma** mensagem de chat (Enter, Ctrl+V, Enter), só com o PoE2 em primeiro plano: o sussurro pronto do site de trade ou, sem ele, um texto no mesmo formato montado pelo app. Só texto começando com `@` (nunca comando `/`), uma linha, até 256 caracteres, no máximo um a cada 3 s; a área de transferência é restaurada | Um clique = uma mensagem no chat, o mesmo caminho dos chat macros |
| Menu rápido de regex (tecla do jogador, padrão F6; só com o PoE2 em foco) | Cada escolha do jogador copia a busca e envia **Ctrl+F e Ctrl+V** (`keybd_event`) para colar no campo de busca do vendedor | São teclas de interface do cliente (focar e colar a busca), não ações no servidor; uma escolha = esse par de teclas, sem repetição. Para não usar, basta deixar a tecla do menu em branco |
| Atalhos (omnikey e opcionais) | `globalShortcut` (RegisterHotKey), registrados só enquanto o PoE2 está em primeiro plano | Fora do jogo as teclas voltam ao normal; os atalhos de navegação só controlam o próprio app |
| Dados do trade em português (só com item em português, ou na abertura se os nomes do jogo estão em português) | Baixa de `br.pathofexile.com/api/trade2/data/{stats,items,static}` as listas públicas de textos, com cache de 12 h | Só dados públicos para traduzir o item; nada do jogador é enviado. Mesmos limites e User-Agent do trade |
| Dados do trade na abertura (checagem de preço ligada) | 4 s depois de abrir, baixa ligas, modificadores, itens e moedas (e câmbio do poe.ninja) | Dados públicos, sem tecla do jogador mas sem ação no jogo; listas com cache de 12 h; preços do poe.ninja só na memória, renovados a cada ~31 min apenas enquanto são usados; decidido pelo autor em 2026-11-29 e 2026-12-02 |
| Atualizador | Consulta `api.github.com` (só a Release pública deste repositório) e baixa o EXE de `github.com`, conferindo tamanho e SHA-256 (sem o SHA-256 informado pelo GitHub, a atualização é recusada) | Não envia dados do jogador; só o pedido público da Release. Pode ser desligado em Configurações |
| Segurar ESC abre o Guia (pode ser desligado) | Com o PoE2 em foco, o ESC é registrado como atalho global (como o Exile-UI faz). Enquanto a tecla está apertada, `GetAsyncKeyState` lê o estado dela; se for solto antes de 0,5 s, o app devolve **um** ESC ao jogo (`keybd_event`); se for segurado, abre o Guia e o jogo não recebe nada | Assim o jogo não pausa ao abrir o Guia. Um toque = um ESC repassado, sem repetição nem automação. Fora do jogo o atalho não existe |
| Localizar o Client.txt | Procura nas pastas padrão da Steam, GGG e Epic | Não consulta o processo do jogo para achar o caminho |

## O que o app NUNCA faz

- Ler ou escrever a memória do jogo.
- Injetar DLL, código ou *hooks* no processo do jogo.
- Capturar a tela, fazer OCR ou ler pixels (nada de barra de EXP).
- Enviar teclas, cliques ou macros ao jogo — exceto a omnikey (um Ctrl+Alt+C por tecla apertada), os chat macros (uma mensagem por escolha), o sussurro ao vendedor (uma mensagem por clique), o Ctrl+F/Ctrl+V do menu de regex e o ESC repassado (um toque curto = um ESC), descritos acima.
- Enviar mais de uma ação por tecla apertada, ou qualquer ação sem o jogador apertar uma tecla ou clicar.
- Abrir *handle* do processo do jogo com direito de leitura/escrita de memória. A única exceção é a consulta do nome do executável (`OpenProcess` com `PROCESS_QUERY_LIMITED_INFORMATION` apenas, mais `OpenProcessToken(TOKEN_QUERY)` só para o bit de elevação, decidida em 2026-11-29 seguindo o PoE Overlay, usada só como último recurso de detecção).
- Automatizar qualquer ação do jogo (a regra da GGG é: uma ação no servidor por tecla apertada pelo jogador).
- Interceptar tráfego de rede do jogo.

## Link para o OBS (opcional, desligado por padrão)

Em Configurações → Transmissão (OBS) o app abre um servidor HTTP **só em 127.0.0.1** (não aparece na rede) para uma Fonte de
Navegador do OBS. Ele mostra os **overlays do próprio Guia** (HUD, timer, notas, menus) e o **app aberto com ESC**, desenhados ao
vivo pelo OBS a partir dos mesmos dados do app. Não há captura de tela nem de imagem.
- O servidor entrega os arquivos do app (código aberto, só leitura) e, com uma **chave secreta** (gerada no computador do jogador,
  regenerável), os dados dos overlays; a página confere o cabeçalho Host (anti DNS rebinding).
- O app aberto é gravado (estrutura da página, estilos e mudanças) **só enquanto o OBS está conectado e o app está aberto por cima
  do jogo**; campos de texto são mascarados. Aparecem na live os textos que estiverem na tela do app.
- Só leitura: o OBS não manda comando nenhum ao app. Não toca no jogo e não envia nada à internet.

## Notas

- O HUD funciona com o jogo em **janela** ou **tela cheia sem bordas** (*windowed fullscreen*).
  Em tela cheia exclusiva, nenhum overlay comum aparece.
- A política oficial de ferramentas de terceiros está na página de
  [Developer Docs](https://www.pathofexile.com/developer/docs) e nos Termos de Uso
  da GGG. Em caso de dúvida sobre um recurso novo, ele não entra.
- O executável não é assinado digitalmente. O Windows SmartScreen pode avisar na
  primeira execução; isso não tem relação com o anti-cheat.

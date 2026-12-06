# Plano de UI/UX

> Plano oficial de evolução da interface do Tchaca Tchaca. O jogo já está
> completo e correto; este documento trata de como ele **parece e se comporta**,
> nos dois modos (mesmo aparelho e online), sem redesenhar a identidade —
> evoluindo dela. Cada item cita evidência no código (`arquivo:linha`) e propõe
> mudança concreta. Este documento define a Fase 3 do [`plano.md`](./plano.md).

## 1. Objetivo e escopo

Três frentes com demanda explícita:

1. **Placar contínuo** acompanhando a partida na tela — inline em telas grandes, num botão no celular.
2. **Mesa que aproveita monitores e notebooks grandes** (hoje o layout morre em 1152 px).
3. **Criação de partida** fluindo da identificação do jogador (nome) para a configuração da sala — com o limite de pontos que o servidor já aceita e a interface nunca ofereceu.

E uma quarta transversal: levantamento geral de usabilidade orientado por um
princípio — **jogo casual e moderno, sem cara de IA** (seção 3).

Está fora de escopo, deliberadamente (registrado para não relitigar):

- **Regras de jogo** — qualquer mudança de regra segue o combinado do README: motor, testes e README juntos.
- **Redesenho do baralho** — as cartas já têm identidade própria (texto desenhado em container queries, verso com trama de losangos).
- **Persistência de partida em andamento** — a partida local é efêmera por definição; no online, o estado mora no servidor.
- **Mãos antigas no placar** (rever as cartas de rodadas passadas) — o histórico de rodadas fica **sem cartas** de propósito (decisão 5.1): cada campo de carta a mais no histórico engorda o snapshot de rede a cada evento e amplia a superfície de privacidade que `checkNoLeak` e o teste de fio protegem.
- **Animar a troca de carta na mão** — a remontagem por `key` da mesa (`HotSeatShell.tsx:38`, `OnlineGameShell.tsx:55`) é também a garantia de limpeza de escolhas pendentes do turno; animar a mão exigiria rever essa estratégia.
- **Chat** — ficou de fora da v1 do online ([plano.md](./plano.md)).

## 2. Estado atual: levantamento com evidência

### 2.1 Telas e navegação

- Sem router: `src/App.tsx` decide a tela por estado. A `SetupScreen` é a entrada do app; "Jogar online" é um botão fantasma no fim do setup (`SetupScreen.tsx:168-172`).
- Telas de jogo: `LookScreen` (olhada inicial), `TableScreen` (a mesa), `PassDeviceScreen` (4 variantes, sempre com resumo do log + placar), `RoundSummaryScreen`, `GameOverScreen`.
- Shells: `HotSeatShell` remonta a mesa com `key={view.phase}` e limpa escolhas pendentes (`HotSeatShell.tsx:38`); `OnlineShell` roteia lobby → sala → mesa com banner de erro global (`OnlineShell.tsx:16-45`); `OnlineGameShell` tem três telas de espera internas e remonta com `key={fase}:{actorId}` (`OnlineGameShell.tsx:55`).
- Online: `OnlineProvider` (278 linhas) é o dono da conexão — socket único em ref, outbox reenviado na reconexão, backoff de 1 s a 15 s com jitter, e o resultado da rodada fica fechado por cliente (`RevealState`) até o jogador abri-lo.

### 2.2 Placar e dados

- O `Scoreboard` (`src/app/components/Scoreboard.tsx:11-26`) mostra **só o total acumulado**: chips com nome + total + badge "tchaca" + destaque dourado no jogador da vez. Aparece na mesa (`TableScreen.tsx:54`), na passagem de aparelho (`PassDeviceScreen.tsx:91`) e nas telas de espera online (`OnlineGameShell.tsx:117,141,158`). **Não** aparece na olhada inicial (`LookScreen`, `LookScreenOnline`).
- `PublicView.scoreLimit` existe (`types.ts:138`, preenchida em `view.ts:90`) e **nenhuma tela o renderiza**: ninguém vê "faltam X para o limite" durante a partida.
- Não existe histórico por rodada: `endRound` (`game.ts:344-397`) monta `roundResult.rows` (pontos, o que entrou, total, resultado do caller — `types.ts:65-86`), mas `next-round` zera `roundResult` (`game.ts:541`) e o log é **podado em 60 eventos** (`game.ts:23,254-255`) sem nenhum evento de pontuação — uma rodada cheia gera dezenas de eventos, ou seja, o log nem cobriria o placar de quatro rodadas.
- A ordenação do fim de jogo ignora `winnerIds` no desempate visual (`GameOverScreen.tsx:13-14`): empate entre perdedores resolve pela ordem de assento, sem marca.

### 2.3 Linguagem visual

- Tema (`src/index.css:4-19`, `@theme` do Tailwind 4): feltro verde (`#0e5c46` e derivadas), creme (`#f4efe2`), dourado (`#f0b429`), carta e tinta (`#fbf8f1`/`#1b1f2a`), vermelho de naipe (`#b5121b`), verso vinho (`#8c1d2f`), danger (`#e5484d`). Fundo do body com gradiente radial de feltro fixo (`index.css:27-43`). **Fonte: pilha do sistema** (`index.css:34-40`) — nenhuma display própria, nenhum `@font-face`: o jogo não tem rosto tipográfico.
- Utilitários próprios (`index.css:60-84`): `.btn` com `min-h-12` e foco visível, variantes primary/ghost/call/quiet, `.panel` semitransparente. O verso de carta com trama de losangos em CSS puro (`index.css:46-58`) é o elemento visual mais autoral do jogo.
- Cartas: `CardFace` desenha rank e naipe em texto medido em `cqw` dentro de `@container` (`Card.tsx`), com `role="img"` e rótulo acessível; figuras por extenso em português (`RANK_LABEL`, `i18n/pt-BR.ts:25-39`).
- Duplicação: `inputClass` e `segmented()` são idênticos em `SetupScreen.tsx:35-40` e `LobbyScreen.tsx:8-18`.

### 2.4 Responsividade

- Só `sm:` (640 px) e `lg:` (1024 px) em todo o projeto; sem `md:`, `xl:` ou `2xl:`.
- Formulários e telas de espera: `max-w-xl`. A mesa: `max-w-6xl` (`TableScreen.tsx:50`) — em monitores grandes o conteúdo morre em 1152 px centralizados. Em `lg:` a mesa vira duas colunas com rail fixo de 420 px (`TableScreen.tsx:61`).
- Mão em grade fixa 2×2 com largura limitada de propósito (`Hand.tsx:19`); monte e descarte crescem até `lg:w-32` e param (`Piles.tsx:18`); adversários são chips em `flex-wrap` sem composição espacial (`Opponents.tsx:19-32`).
- O modal de regras já é bottom-sheet no celular (`RulesModal.tsx:23`) — o padrão que o placar vai seguir.

### 2.5 Movimento e feedback

- Tudo o que existe: `transition duration-150` nos botões com `active:scale-95` (`index.css:62-79`) e `hover:-translate-y-1` na mão (`Hand.tsx:45`). Troca de tela é remontagem seca por `key`. Nenhum `@keyframes` no CSS.
- `Countdown.tsx:39` retorna `null` quando o tempo zera: o esgotamento **não é anunciado** — quem é pulado só descobre depois, no histórico.

### 2.6 Lacunas de UX

- **Sem saída da partida local em curso**: só o `GameOverScreen` tem `onRestart` (`GameOverScreen.tsx:49`); no meio do jogo, fechar a partida é recarregar a página.
- **Ações destrutivas sem confirmação**: "Sair da sala" e "Encerrar sala para todos" executam num toque (`RoomScreen.tsx:80-87`) — a segunda acaba a partida de todos sem passo nenhum.
- **`busy` sem feedback**: entre a jogada e o sync os botões só ficam mortos (`ActionBar.tsx:41`; contrato documentado em `game-context.ts:14-19`) — nenhuma linha diz "sua jogada saiu".
- **Log não navegável**: `<details>` fechado por padrão com limite de 8 eventos na mesa e 3 na passagem (`EventLog.tsx:32`, `PassDeviceScreen.tsx:87`) — os 60 guardados não são acessíveis.
- **Banner de erro global sticky**: cobre o topo em toda tela online (`OnlineShell.tsx:27-41`); o texto de `game-error` não diz o que fazer.
- **Acessibilidade**: bom alicerce (`aria-label`, `role`, `aria-pressed`, `aria-live`, foco visível nos botões); faltam focus-trap e retorno de foco no `Modal` (`RulesModal.tsx`), `prefers-reduced-motion` (nada no `index.css`) e landmarks (`<main>`).

### 2.7 Identidade do jogador

- Online: nome pedido no lobby com prefill da sessão anterior (`LobbyScreen.tsx:27`), guardado em `tchaca-online:v1` junto de código, seat e token (`online/session.ts:7-15`). O servidor valida, normaliza e recusa repetido — a identidade existe de ponta a ponta.
- Hot-seat: nomes digitados no setup ficam **só em memória** (`App.tsx:44-49` sobrevivem a "jogar de novo", morrem no recarregar).
- **Limite de pontos no online**: o protocolo aceita `scoreLimit` no `create` (`protocol/messages.ts:57-61`), o servidor clampa e aplica o padrão 50 (`rooms.ts:277-281,333`), o README e o [`plano.md`](./plano.md) prometem que o anfitrião escolhe — e a `LobbyScreen` nunca manda o campo (`LobbyScreen.tsx:42-47`). A `RoomView` nem carrega `scoreLimit` (`protocol/messages.ts:16-22`): quem entra na sala não sabe em quantos pontos está jogando.

### 2.8 i18n e testes (restrições que o plano preserva)

- Todo texto visível mora em `src/i18n/pt-BR.ts`, organizado por tela; `describeEvents` cobre os eventos do log; `online.errors` é `Record<ErrorCode, string>` (`i18n/pt-BR.ts:358`) — recusa nova no servidor quebra o typecheck até ganhar frase.
- Motor: `game-simulation.test.ts` (300 partidas ao acaso) e `checkNoLeak`/`checkTableInvariants` (`helpers.ts:207,255`) são a rede de segurança; no fio, `wire-privacy.test.ts` garante que nenhum payload cita carta que o destinatário não pode ver, usando o mesmo `publicCardIds` dos testes do motor (`helpers.ts:241`).
- Interface: testes em jsdom com `FakeSocket` injetável, queries por texto do i18n e por role — nunca por classe CSS.

## 3. Princípios de design

O Tchaca Tchaca é um jogo de mesa para pessoas reais na mesma sala. A interface
deve parecer feita por alguém que gosta de jogar cartas, não gerada por um
template. Em ordem de prioridade:

1. **A mesa é a protagonista.** Feltro, cartas e placar fazem o trabalho visual; a interface ao redor é silenciosa. A ousadia se concentra num lugar por tela (o verso vinho, o código da sala); o resto é quieto.
2. **Movimento só quando a ação pede.** Anima a jogada, a mudança de vez, o resultado da rodada e o esgotamento do tempo — cada animação responde a um evento do jogo. Nada de entrada decorativa por seção.
3. **Informação de jogo sempre à mão.** Placar, limite e rodada estão a um toque em qualquer tela e em qualquer tamanho; nunca exigir memória do jogador.
4. **Casual, não corporativo.** Sem densidade de dashboard, sem cards idênticos de produto, sem copy de landing page. Botão grande, texto direto, voz de mesa.
5. **Acessibilidade como piso, não como recurso.** Foco visível, reduced-motion, contraste — embutidos no componente, nunca anunciados na tela.
6. **Português de mesa, não de manual.** Todo texto sai do `i18n/pt-BR.ts`, escrito como se fala na partida: "Faltam 12 pontos", não "Restam 12 pontos para o objetivo estabelecido".

### 3.1 Checklist "sem cara de IA" (aplicar a cada tela nova ou alterada)

- [ ] Não usa paleta genérica de branding fake (creme + serifada + terracota; gradiente aqua/roxo).
- [ ] Nenhum conjunto de cards idênticos com a mesma sombra e o mesmo raio — hierarquia real, densidade variada.
- [ ] Nenhum rótulo em caps-lock ornamentado em todo título (hoje aparece no título da mão, `TableScreen.tsx:96`, e no badge "tchaca", `Scoreboard.tsx:20` — manter raro e funcional).
- [ ] Nenhuma seta "→" em botão; seta só quando aponta algo real.
- [ ] Nenhuma string-meta com ponto médio ("recurso · recurso · recurso") como título.
- [ ] Nenhuma animação de entrada por seção; cada animação responde a uma ação ou evento de jogo específico.
- [ ] Uma só ideia ousada por tela; o resto é quieto.
- [ ] Os textos lidos em voz alta soam como alguém na mesa falaria.
- [ ] Funciona sem a fonte custom (fallback digno), com reduced-motion e sem rede.

## 4. Direção visual: evolução da identidade

A identidade atual é boa e reconhecível: feltro verde profundo, creme, dourado e o verso vinho
com trama. **Evolução, não redesign** — com uma exceção decidida depois do plano original: o
usuário pediu um menu principal estruturado como o do Gartic (painel central, fita "JOGAR",
duas colunas com "OU", botões grandes saturados) e aprovou levar o **visual cartoon completo**
(bordas grossas, sombras duras deslocadas, painel creme, fundo estampado). O registro do que
mudou:

- **Cores**: mantidas (feltro/creme/dourado/vinho). O padrão de naipes (♥♦♠♣ em SVG, ~7%
  opacidade) entra como primeira camada do fundo do body.
- **Tipografia**: Bricolage Grotesque (decisão 5.4) com peso maior nos títulos dos painéis de
  creme e na fita; corpo e números seguem na pilha do sistema.
- **Formas — a exceção cartoon**: as telas **fora da partida** (menu, setup, lobby, sala) usam
  `.panel-cream` (creme, borda 4px em `card-ink`, `rounded-3xl`, sombra dura `0 8px 0`) e os
  botões coloridos ganham borda grossa + sombra dura com aperto por `translate` (não `scale`).
  As telas **dentro da partida** (mesa, passar aparelho, resultado) mantêm `.panel` escuro por
  legibilidade sobre o feltro — decisão deliberada, não esquecimento. `btn-quiet` segue chapado;
  sobre creme usa-se `btn-quiet-ink`.
- **Textura**: a trama de losangos do verso continua o vocabulário de textura (cabeçalho do
  sheet do placar); o padrão de naipes do fundo é a mesma ideia expandida.
- **Movimento**: catálogo fechado no item O2 do inventário. Nada fora do catálogo entra no
  código — hover/aperto de botão é transição, não animação nova.

## 5. Decisões técnicas (fechadas)

### 5.1 Histórico de rodadas: campo no motor, sem cartas

**Decisão**: o motor ganha um campo dedicado `history: RoundRecord[]` no `GameState`, exposto na `PublicView`, com linhas **sem cartas** — nem evento de log, nem acumulação no cliente.

Justificativa:

- **Não é evento de log** porque o log é podado em 60 (`game.ts:23,254-255`): um evento por rodada seria descartado na terceira ou quarta rodada — justamente quando o histórico começa a valer. E um evento carregando as mãos viria a quebrar `checkNoLeak`/`wire-privacy` depois da poda: `publicCardIds` (`helpers.ts:241`) só retém o público **do instante**; cartas de rodadas passadas saem do conjunto e viram vazamento.
- **Não é acumulação no cliente** porque morre exatamente no caso de uso principal — recarregar a página ou reconectar depois de cair: a acumulação local se perde, e o jogador que voltou quer saber como está. O sync manda a `PublicView` completa a cada evento, então histórico no motor sobrevive a reconexão de graça.
- **Sem cartas** = superfície de vazamento zero: nomes, ids, pontos, totais, resultado do caller e empate são dados públicos por definição; nenhum dos dois verificadores precisa mudar.

Forma concreta: `types.ts` ganha `RoundScoreRow` (os campos de `RoundRow`, menos a mão) e `RoundRecord { round, callerId, rows, tiebreak }`; `GameState.history: RoundRecord[]`; `endRound` faz push junto do `roundResult` (`game.ts:377-388`); `draft()` clona o array (`game.ts:238-252` — cuidado: o spread raso carrega a referência, o clone precisa de linha própria); `next-round` **não** toca nele (`game.ts:536-545`); `publicView` expõe (`view.ts:87-107`); `index.ts` exporta os tipos. Sem cap: uma partida a 100 pontos com 6 jogadores termina com registros de ~90 bytes cada — poucos KB no pior caso, e o `maxPayload` de 4 KB limita só mensagens recebidas pelo servidor.

### 5.2 Placar lateral: aba + leaderboard

**Decisão** (evoluída depois do desenho original de "faixa + sheet", por pedido do usuário): o
placar das telas de jogo é um **leaderboard lateral** — `ScoreboardDrawer`, painel que entra
deslizando da borda direita, com os jogadores **ordenados por menos pontos** (menor soma vence)
e a posição de cada um (`1º`, ouro para o líder). Quem controla a exibição é uma **aba fixa na
borda direita**: fechada, ela segue informando — mostra `1º {líder} · {placar}` (ou o vencedor)
em tempo real; aberta, traz o leaderboard, a linha do limite e a tabela jogadores × rodadas
(`ScoreHistoryTable`, alimentada pelo histórico da decisão 5.1). Fechada por padrão, em todo
tamanho — a informação essencial não desaparece porque mora na aba. O antigo `ScoreboardSection`
(faixa no celular + bloco inline no desktop) foi substituído por este desenho em todas as telas
de jogo.

**Exceções de design**: a `PassDeviceScreen` mantém o placar **inline** em todo tamanho — aquela
tela existe para ser lida de longe, por quem ainda não tem o aparelho — e o `GameOverScreen`
mantém a classificação final própria. Ambos também em formato leaderboard (menos pontos em
primeiro).

O catálogo de movimento ganhou `toast-in/out` e `slide-in` para o aviso flutuante e o placar
lateral (item 5 da lista no `index.css`); todas morrem no reduced-motion.

### 5.3 Nomes do hot-seat: persistir, em chave própria

**Decisão**: persistir os defaults do setup (nomes, contagem, limite) em `tchaca-hotseat:v1`, num módulo novo `src/app/setup-store.ts` espelhando o padrão de `online/session.ts` (chave versionada, validação de forma, silêncio se o storage falhar). `App.tsx` carrega dele na montagem e salva quando a partida começa. A partida em andamento **não** é persistida — recarregar recomeça, e a tela de saída (item P10) diz isso. `tchaca-online:v1` não é tocado.

### 5.4 Tipografia: Bricolage Grotesque, auto-hospedada

**Decisão**: `@fontsource-variable/bricolage-grotesque` (licença OFL, empacotada no projeto — zero request externo em runtime, funciona offline). Entram na display: títulos de tela, o código da sala (`RoomScreen.tsx:31`), o título do placar no sheet, o "X venceu!" do fim de jogo e o badge "tchaca". **Números do placar e do cronômetro ficam na pilha do sistema** com `tabular-nums` — estabilidade de largura sem depender de a display ter a feature `tnum` (só estender se verificar, na onda 3). Corpo de texto: mantém a pilha do sistema. Instalação: dependência npm + `@import` no topo do `index.css` + `--font-display` no `@theme` (vira utilitário `font-display`). Fallback: `ui-rounded, system-ui, sans-serif`, com `font-display: swap`.

Descartadas, para o registro: **Fraunces** — cai no clichê creme + serifada que o checklist proíbe; **Space Grotesk** — cara de landing page de startup, não de mesa de jogo.

### 5.5 Mesa espacial em telas grandes: a partir de `xl:`

**Decisão**: vale, e degrada por cortes de breakpoint, sem JS:

- `lg:` (hoje): mantém o grid de duas colunas (`TableScreen.tsx:61`), com rail maior (`460px`) e contêiner até `max-w-7xl`.
- `xl:`/`2xl:`: a coluna da mesa vira **mesa espacial** — os adversários saem da fileira de chips e formam um arco sobre o feltro (mesmo `<ul>`, cada `li` com offset por `transform` calculado em render pela posição relativa ao centro, sem rotação e sem `position:absolute`, então a altura sempre fecha), e o centro (monte e descarte) cresce (`xl:w-40`, `2xl:w-48`).
- Menor que `xl`: nada muda — os chips `flex-wrap` atuais permanecem; o celular nunca é afetado. O arco é enriquecimento progressivo, não um layout paralelo.

### 5.6 Criação online: uma tela, identidade primeiro

**Decisão**: a criação continua em **uma tela** — o lobby — com a identidade no topo (nome, com prefill da sessão), "criar sala" com **limite de pontos + tempo por turno** no meio e "entrar com código" embaixo. Sem tela de identificação separada: o nome já é o primeiro campo, e o fluxo fica a dois toques de criar ou entrar.

## 6. Inventário priorizado

Formato: problema (evidência) → proposta · modos · esforço · onda · testes · riscos.
Esforço: S ≤ meio dia · M ≈ 1–2 dias · L ≥ 3 dias.

### Onda 1 — o núcleo pedido

**P1. Histórico de rodadas no motor**
Problema: impossível saber o placar por rodada; `roundResult` morre no `next-round` (`game.ts:541`); log podado em 60 (`game.ts:23`). Proposta: conforme 5.1 — `types.ts`, `game.ts`, `view.ts`, `index.ts`. Modos: ambos. Esforço: M. Onda: 1. Testes: bloco novo em `game-scoring.test.ts` (histórico cresce 1 por rodada; linhas sem mão; totais batem com `players[].score`; `next-round` preserva) e a rede intacta: `game-simulation.test.ts` + `wire-privacy.test.ts` explícitos no comando de verificação. Riscos: esquecer de clonar `history` no `draft()` quebraria a imutabilidade que os testes de estado novo exercitam.

**P2. Placar enriquecido (delta da rodada e limite)**
Problema: só o total acumulado (`Scoreboard.tsx:11-26`); `scoreLimit` nunca renderizado; delta inexistente. Proposta: uma vez por placar, a linha "faltam X para o limite" (ou "alguém fechou"); no fim de rodada (`roundResult` presente), o chip mostra `+N` / "zerou" / "dobrou"; mantém badge e destaque do jogador da vez. Chaves novas em `i18n/pt-BR.ts`. Modos: ambos (tudo vem da `PublicView`). Esforço: M. Onda: 1. Testes: `round-flow.test.tsx` — após fechar rodada, delta e limite visíveis. Riscos: largura no celular — resolvido pela faixa do P3.

**P3. Placar responsivo: faixa + sheet no celular**
Problema: o bloco inline é o único formato (`TableScreen.tsx:53-55`); pedido explícito de botão no celular. Proposta: conforme 5.2 — `ScoreboardSection` (faixa + sheet) e `ScoreHistoryTable`, integrando mesa, olhadas e esperas; `PassDeviceScreen` mantém inline. Modos: ambos. Esforço: M. Onda: 1. Testes: novo `scoreboard.test.tsx` — faixa abre o sheet, sheet lista jogadores e rodadas, fechar por Esc e por botão. Riscos: o `Modal` precisa do gerenciamento mínimo de foco (P14) pousando junto.

**P4. Placar na olhada inicial**
Problema: `LookScreen` e `LookScreenOnline` não mostram placar nenhum. Proposta: absorvido pelo P3 — as duas telas passam a usar `ScoreboardSection`; numa partida nova o sheet mostra os zeros e o limite, o que já orienta. Modos: ambos. Esforço: S (contido no P3). Onda: 1. Testes: os das olhadas continuam passando com a faixa presente e nenhuma carta a mais (`expectCardNeverShown`).

**P5. Mesa para telas grandes**
Problema: teto `max-w-6xl` (`TableScreen.tsx:50`); rail fixo de 420 px (`TableScreen.tsx:61`); só `sm:`/`lg:` no projeto. Proposta: conforme 5.5 — `TableScreen` (contêiner `xl:max-w-7xl` e `2xl:` acima), `Opponents` (variante arco por `transform`), `Piles` (`xl:w-40`, `2xl:w-48`), `Hand` (`xl:` um pouco maior). Modos: ambos (mesa compartilhada). Esforço: M–L. Onda: 1 (arco básico); refino na onda 3 (O3). Testes: nenhum de layout em jsdom — cobertura manual em 1280/1440/1920 (seção 8); os testes existentes não podem mudar de resultado (mesma estrutura de DOM, só classes). Riscos: arco com 5 adversários em 1280 px pode apertar — o cálculo de offset precisa de teto; validar no manual.

**P6. Limite de pontos na criação online**
Problema: protocolo aceita (`protocol/messages.ts:57-61`), servidor clampa com padrão 50 (`rooms.ts:277-281,333`), README e plano prometem — e o lobby nunca manda (`LobbyScreen.tsx:42-47`). Proposta: o mesmo segmentado 25/50/100 + custom do `SetupScreen` (reusa o P7) e o `create` passa `scoreLimit`. Modos: online. Esforço: S. Onda: 1. Testes: `online-lobby.test.tsx` — criar com 25 envia `scoreLimit: 25`; sem escolha, manda 50. Riscos: nenhum — o servidor já suporta.

**P7. Deduplicação de formulário**
Problema: `inputClass` e `segmented()` copiados em duas telas (`SetupScreen.tsx:35-40`, `LobbyScreen.tsx:8-18`). Proposta: `src/app/components/form.tsx` exporta `inputClass` e `Segmented` (botão com `aria-pressed`); as duas telas importam, e os controles novos (P3, P6) nascem daí. Modos: ambos. Esforço: S. Onda: 1. Testes: os existentes cobrem (mesmas queries).

**P8. A sala mostra a regra da casa (`scoreLimit` no `RoomView`)**
Problema: `RoomView` não carrega `scoreLimit` (`protocol/messages.ts:16-22`) — quem entra não sabe em quantos pontos está jogando; a sala mostra só o tempo. Proposta: campo `scoreLimit: number` no `RoomView`, repassado pelo `roomView()` do servidor; a `RoomScreen` exibe "Partida até X pontos" ao lado do tempo. Mudança aditiva de protocolo, cliente e servidor no mesmo deploy; os guards validam campos obrigatórios e toleram extras (`guards.ts:52-61`), então nenhuma checagem muda. Modos: online. Esforço: S. Onda: 1. Testes: `rooms.test.ts` — criar com 25 → `RoomView.scoreLimit === 25`.

**P9. Defaults do hot-seat persistidos**
Problema: nomes e limite só em memória (`App.tsx:44-49`) — recarregar perde tudo. Proposta: conforme 5.3 — novo `src/app/setup-store.ts` + carga/salvamento no `App.tsx`. Modos: hot-seat. Esforço: S. Onda: 1. Testes: novo `setup-store.test.ts` (Node puro) — roundtrip, forma inválida → null, storage lançando → silêncio.

### Onda 2 — confiança e acabamento

**P10. Confirmações de saída**
Problema: "Sair da sala"/"Encerrar sala para todos" num toque (`RoomScreen.tsx:80-87`); a partida local não tem saída nenhuma no meio do jogo (`GameOverScreen.tsx:49` é o único caminho). Proposta: `ConfirmDialog` sobre o `Modal` (título, texto, botão destrutivo `.btn-call`, cancelar) nas duas ações da sala — o texto do encerramento deixa claro que acaba para todos; no hot-seat, um botão quieto "Encerrar partida" no header (`GameHeader`) abre o diálogo e volta ao setup, avisando que a partida não é guardada. Modos: ambos. Esforço: M. Onda: 2. Testes: confirmar chama `close-room`; no hot-seat, confirmar volta ao setup. Riscos: mudança de props de `GameHeader`/shells — mecânica nos testes que montam o shell.

**P11. Feedback de `busy`**
Problema: entre jogada e sync os botões só ficam mortos (`ActionBar.tsx:41`). Proposta: com `busy`, o painel mostra "Jogada enviada…" (`role="status"`, `aria-live="polite"`). Modos: online (hot-seat não tem `busy`). Esforço: S. Onda: 2. Testes: `online-game.test.tsx` — o status aparece ao enviar e some no sync.

**P12. O cronômetro anuncia o esgotamento**
Problema: `Countdown` some em silêncio ao zerar (`Countdown.tsx:39`); o pulo só aparece depois no histórico. Proposta: ao chegar a 0, renderiza "Tempo esgotado" (cor `danger`, `role="status"`) e permanece até o próximo sync trocar prazo ou jogador; os tiques continuam mudos (`aria-live="off"` hoje, `Countdown.tsx:41` — cada segundo anunciado é ruído). Modos: online. Esforço: S. Onda: 2. Testes: prazo curto no `FakeSocket`, avançar o timer, ver o texto. Riscos: testes que dependem do `null` pós-prazo pedem ajuste.

**P13. Histórico de jogadas navegável**
Problema: `<details>` fechado com limite 8/3 (`EventLog.tsx:32`, `PassDeviceScreen.tsx:87`) — os 60 eventos não são acessíveis. Proposta: na mesa, o `<details>` aberto mostra a lista completa com `max-h` e rolagem; a passagem de aparelho mantém o resumo de 3 (é uma tela de resumo). Modos: ambos. Esforço: S. Onda: 2. Testes: `turn-flow.test.tsx` — abrir o detalhe e ver mais de 8 linhas.

**P14. Modal: foco preso e devolvido**
Problema: o `Modal` não prende o foco, não o devolve e não define foco inicial (`RulesModal.tsx`). Proposta: foco no botão "Fechar" ao montar, devolução ao elemento que abriu ao desmontar, ciclo de Tab preso ao container no `keydown` — sem dependência nova. Modos: ambos. Esforço: S–M. Onda: 2 (mínimo viável pousa com o P3 na onda 1). Testes: novo `modal.test.tsx` — Tab cicla, Esc fecha, foco retorna.

**P15. Landmarks e `prefers-reduced-motion`**
Problema: sem `<main>` nos shells; nenhuma media query de movimento no `index.css`. Proposta: `<main>` no conteúdo dos shells; bloco `@media (prefers-reduced-motion: reduce)` que zera duração de transição e animação global — é também a salvaguarda do catálogo do O2. Modos: ambos. Esforço: S. Onda: 2. Testes: sem automação — revisão manual (seção 8).

**P16. Fim de jogo: vencedor explícito, desempate estável**
Problema: a ordenação ignora `winnerIds` (`GameOverScreen.tsx:13-14`); empate entre perdedores resolve por ordem de assento, sem marca. Proposta: ordenar por pontos com `winnerIds` primeiro, depois a ordem da mesa; o vencedor leva badge "venceu" além do destaque dourado. Modos: ambos. Esforço: S. Onda: 2. Testes: `round-flow.test.tsx` — ordem e badge corretos num placar montado.

**P17. Banner de erro menos intrusivo**
Problema: faixa sticky vermelha cobre o topo em toda tela online (`OnlineShell.tsx:27-41`); `game-error` não orienta. Proposta: banner flutuante (rodapé no celular, topo à direita no desktop) com entrada única e curta; `game-error` passa a dizer "Sua última jogada não foi aceita. Tente de novo." (chave específica em `online.errors`, que aceita texto novo sem quebra — `i18n/pt-BR.ts:358`). Modos: online. Esforço: S. Onda: 2. Testes: recusa exibe e dispensa.

**O1. Tipografia display**
Problema: pilha do sistema como identidade (`index.css:34-40`) — o jogo não tem rosto tipográfico. Proposta: conforme 5.4 — dependência, `@import` e `--font-display` no `index.css`; classes nos títulos, código da sala, placar de fim de jogo e badge "tchaca". Modos: ambos. Esforço: S. Onda: 2 (barato e de efeito imediato). Testes: nenhum automatizado; manual de fallback (desligar a fonte no devtools). Riscos: peso do woff2 variável (~100 KB) é aceitável; `font-display: swap` evita texto invisível.

### Onda 3 — personalidade

**O2. Movimento dirigido (catálogo fechado)**
Problema: trocas secas por `key`; a jogada não tem resposta visual. Proposta: **exatamente quatro** animações, todas CSS, todas mortas pelo reduced-motion do P15:
1. **deal-in**: a carta virada e o novo topo do descarte entram com meia-volta curta (escala 0,9→1 e rotação leve);
2. **vez**: o chip do jogador da vez pulsa uma vez quando a vez muda;
3. **delta**: no fim de rodada, o `+N` sobe e some uma vez;
4. **esgotamento**: um pulso danger no "Tempo esgotado" (P12).
Nada de entrada por seção, nada de escadinha no resultado, **nada na mão** (fora de escopo, seção 1). Modos: ambos. Esforço: M. Onda: 3. Testes: não automatizável em jsdom — manual + revisão do checklist. Riscos: as `key` novas mudam o DOM — conferir que as queries dos testes não dependem da estrutura alterada.

**O3. Refino da mesa espacial e densidade**
Problema: o P5 entrega o arco básico; o `2xl:` e as transições ficam grosseiras. Proposta: transição suave de offset nos adversários, espaçamento do arco afinado por contagem, respiro do rail em `2xl:`, textura do verso reaplicada no cabeçalho do sheet do placar (seção 4). Modos: ambos. Esforço: M. Onda: 3. Testes: manual. Riscos: nenhum funcional.

**O4. Auditoria final**
Proposta: passada do checklist (3.1) em todas as telas, contraste do `cream-muted` em textos pequenos, fallback sem fonte e reduced-motion ligado. Esforço: S. Onda: 3. Testes: roteiro manual da seção 8.

## 7. Ondas

**Onda 1 — o núcleo pedido (P1–P9).** O jogo passa a informar pontuação de verdade: histórico por rodada no motor, delta e limite no placar, placar na olhada e no celular com um botão que abre o sheet; a mesa aproveita monitores grandes; criar sala online expõe o limite de pontos que o servidor já aceita; o hot-seat lembra os nomes. O jogador responde "em quanto estou? faltam quanto?" sem pensar.

**Onda 2 — confiança e acabamento (P10–P17, O1).** Saídas confirmadas, jogada enviada visível, tempo esgotado anunciado, log navegável, modal acessível, e o jogo ganha um rosto tipográfico próprio.

**Onda 3 — personalidade (O2–O4).** A partida responde: a carta entra, a vez muda, o placar dança uma vez. Mesa afiada em telas grandes e auditoria anti-clichê fechando.

Dependências: P2, P3 e P4 dependem de P1 (dados); P3 usa o mínimo do P14; P6 usa o P7; O2 depende de P15 (reduced-motion) e P12; O3 depende de P5. Nada nas ondas 2 e 3 depende de mudança de motor ou protocolo.

## 8. Verificação por onda

Comandos comuns a todas: `npm test`, `npm run typecheck`, `npm run lint`. Desenvolvimento manual: `npm run dev` — cliente em http://localhost:5173, WebSocket na **8787** via proxy `/ws` do Vite (a porta 8080 fica de fora: é de outro serviço desta máquina). Online se testa com dois navegadores (janela normal + anônima) no mesmo 5173.

**Onda 1**

- Motor e fio intactos: `npx vitest run src/engine/__tests__/game-simulation.test.ts src/server/__tests__/wire-privacy.test.ts` — os dois verdes provam que o histórico sem cartas não abriu superfície de privacidade (o `checkNoLeak` roda dentro da simulação).
- Manual hot-seat: partida 4×50 completa — no celular (DevTools em 390 px), a faixa abre o sheet com o histórico; no desktop (1440 px), bloco inline e mesa em `xl:` com o arco; recarregar o setup traz os nomes; a olhada mostra a faixa; fechar rodada mostra delta e "faltam X".
- Manual online: criar sala com limite 25 (a sala mostra "Partida até 25"), entrar de outro navegador, jogar duas rodadas, **derrubar e subir o servidor** e reconectar — o histórico de rodadas tem que estar lá; é o gancho da decisão 5.1.
- Interface: `npx vitest run src/app/__tests__` inteiro.

**Onda 2**

- Destrutivos: "Encerrar sala para todos" e "Sair da sala" pedem confirmação e têm como cancelar; o "Encerrar partida" do hot-seat volta ao setup no meio da rodada.
- `busy`: jogar com a rede estrangulada no DevTools e ver o "Jogada enviada…"; prazo de 15 s vencer e ver o "Tempo esgotado" antes do pulo chegar pelo sync.
- Modal: percorrer com Tab, fechar com Esc, foco de volta no gatilho.
- Typecheck + grep de conferência: nenhum literal de interface fora de `pt-BR.ts`.

**Onda 3**

- Manual com `prefers-reduced-motion: reduce` no DevTools: nenhuma animação roda.
- Sem rede (offline no DevTools): a fonte cai no fallback e nada quebra.
- 1920 px e 2560 px: arco e rail sem aperto; revisão do checklist 3.1 tela a tela.

**Invariantes permanentes**: `npm test` inclui as 300 partidas da simulação e o teste de fio — verdes são condição de merge; qualquer item que toque `src/engine/` exige os dois explícitos no comando de verificação.

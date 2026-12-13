# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## O projeto

Tchaca Tchaca: jogo de baralho online para 2–6 pessoas, cada uma do seu aparelho. O servidor é autoritativo e o motor de regras é escrito para rodar nele. Regras do jogo, comandos de execução e decisões de design estão no `README.md`; o plano de fases, em `docs/plano.md`.

## Comandos

Precisa de Node.js 20.19 ou mais novo.

```bash
npm run dev         # sobe o cliente (http://localhost:5173) e o servidor online juntos
npm run dev:client  # só o cliente (Vite)
npm run dev:server  # só o servidor online (tsx watch)
npm test            # todos os testes, uma vez (vitest run)
npm run test:watch  # testes em modo watch
npm run typecheck   # só confere os tipos (tsc -b)
npm run build       # confere os tipos e gera dist/ e o servidor em dist-server/
npm start           # produção: node dist-server/main.js serve o cliente e o WebSocket
npm run lint        # oxlint
```

Um único arquivo: `npx vitest run src/engine/__tests__/game-tchaca.test.ts`.
Um único teste pelo nome: `npx vitest run -t "parte do nome do teste"`.

## Arquitetura

Cinco zonas com fronteiras duras:

- `src/engine/` — motor de regras em TypeScript puro: sem React, sem DOM, sem imports de `app` ou `i18n`. Essa fronteira é **verificada, não convencional**: `.oxlintrc.json` proíbe os imports com `no-restricted-imports` e o `tsconfig.engine.json` compila o motor isoladamente. O motivo é a Fase 4: este mesmo código roda no servidor.
- `src/protocol/` — tipos que atravessam a rede (`ClientMessage`, `ServerMessage`, `RoomView`, `GameSync`, `ErrorCode` + guards de tipo): sem React, sem DOM, sem imports de `app`, `i18n` ou `server`. O cliente fala com o servidor exclusivamente por aqui.
- `src/server/` — servidor autoritativo (`rooms.ts` com as salas, `session.ts` cola ws↔store, `main.ts` processo): importa só `engine` e `protocol`; o `app` nunca importa `server`. Fronteiras também verificadas no `.oxlintrc.json`.
- `src/app/` — interface (React 19, Vite, Tailwind 4): o cliente online (lobby, sala e mesa).
- `src/i18n/` — todo texto visível ao usuário, em `pt-BR.ts`. Nenhum texto de interface fora daqui.

### Fluxo central do motor

- `createGame(config, rng)` → `GameState`; `applyAction(state, action, rng)` → **estado novo**, nunca modifica o recebido. Jogada ilegal lança `RuleError` com um `code` tipado (`RuleErrorCode`) e deixa o estado intacto.
- `legalActions(state, playerId?)` é a fonte única do que é permitido. A interface habilita controles por essa lista (`ActionBar` usa `view.legal`); `applyAction` revalida e recusa, inclusive jogada fora da vez (`playerId` vem em toda ação justamente para isso). Num servidor, isso permite aplicar a ação de um cliente sem confiar nele.
- `forfeitTurn(state, playerId)` é a única operação de estado fora de `legalActions`, de propósito: o pulo por tempo esgotado é evento de relógio, coisa do servidor (`rooms.ts` guarda o prazo e chama no tique), nunca uma ação que um cliente possa pedir. O motor continua sem relógio.
- `viewFor(state, playerId)` (`engine/view.ts`) monta a `PlayerView`: carta que o jogador não deve ver **não existe na visão** — as dele para baixo viram `{ kind: 'hidden' }`, as dos adversários não aparecem. `publicView` é a parte igual para todos. A interface é desenhada só de visões, nunca de `GameState`.
- `state.log` guarda `PublicEvent`s (limite de 60) e nenhum evento pode citar carta que só o dono viu.

### Fluxo online (`src/server`)

- Salas em memória com código de 4 chars. O servidor guarda o `GameState` — ele nunca sai do servidor — e manda, por conexão, `PublicView` + a `PlayerView` do lugar (snapshot completo por evento, montado pelo `viewFor`); o `playerId` da ação recebida é ignorado e sobrescrito pelo do seat da conexão. Identidade para reconexão: token por seat (`node:crypto`), entregue no `joined` e guardado em `localStorage` (`tchaca-online:v1`); `rejoin` substitui o socket antigo.

### Máquina de fases

`setup → turn → decide → turn-end → round-over → game-over`

- `setup` (olhada inicial) **não é turno**: a ordem (`lookOrder`) começa no jogador seguinte ao primeiro da rodada, e quem abre a rodada olha por último e joga logo em seguida (`beginTurns`).
- `decide` existe só depois de `flip`: o jogador troca a carta virada (`keep-flipped`) ou a descarta (`discard-flipped`).
- `turn-end` oferece `end-turn` ou `tchaca`. Um tchaca-tchaca em andamento (`state.tchaca`) faz a rodada acabar quando a volta completa chega a quem pediu (`passTurn` → `endRound`); os outros jogadores têm um turno cada e não podem pedir outro.
- Monte vazio: `drawCard` embaralha o descarte (menos o topo) e o torna o novo monte.

### Cliente online (`src/app`)

- A tela inicial é o lobby (`LobbyScreen`): nome do jogador (guardado nas preferências, `tchaca-settings:v1`, e também editável nas configurações) e os dois caminhos — criar sala ou entrar com o código.
- `OnlineProvider` dono da conexão (reconexão com backoff e rejoin automático pela sessão em `tchaca-online:v1`) e monta o `GameContext` quando a partida chega: `TableScreen`, `Scoreboard` e as telas de fim de rodada funcionam sobre essa ponte sem saber que o jogo é online.
- Cada cliente abre o próprio resultado da rodada (`revealResult`); `TableScreen` usa fase + jogador da vez como `key` para remontar e limpar escolhas pendentes do turno.

### Aleatoriedade

A fonte de aleatoriedade (`Rng = () => number`) é parâmetro: o servidor usa `Math.random`, e os testes usam `createSeededRng` (mulberry32, em `engine/rng.ts`). `applyAction` recebe o `rng` porque pode comprar e embaralhar.

## Testes

- Por padrão os testes rodam em Node puro (`test.environment: 'node'` no `vite.config.ts`); cada arquivo de teste de interface pede jsdom com `// @vitest-environment jsdom` na primeira linha.
- Reaproveite os utilitários de `src/engine/__tests__/helpers.ts`: fixtures por fase (`newGame`, `gameAtFirstTurn`, `openedRound`, `setHands`), `handOf(pontos)` monta uma mão que soma exatamente `pontos`, `errorCode(fn)` captura o `RuleErrorCode`, e dois verificadores de invariante — `checkTableInvariants` (104 cartas únicas na mesa, mãos de 4) e `checkNoLeak` (nenhuma visão cita carta que o dono não pode ver). Mudanças no motor devem manter ambos sendo exercitados.
- `game-simulation.test.ts` joga 300 partidas completas com jogadas escolhidas ao acaso; é a rede de segurança contra travamentos e vazamentos.
- O online estende essa rede de segurança para o fio: os testes de `src/server/__tests__/` garantem que nenhum payload entregue a um cliente contém id de carta que ele não pode ver. Os do cliente online ficam em `src/app/__tests__/online-*.test.tsx`.

## Convenções

- Tudo em português, inclusive os comentários do código — eles explicam o porquê, não o quê.
- Estilo: sem ponto e vírgula, aspas simples. O oxlint não impõe estilo; siga o entorno.
- O motor compila com `erasableSyntaxOnly`: nada de `enum`, `namespace` ou parâmetros de construtor com modificadores.
- As regras que o plano não define e foram assumidas (quem começa, desempate no limite, pontuação-limite padrão) estão listadas no fim da seção "Regras implementadas" do README. Mudar uma delas é mudança de regra de jogo: ajuste motor, testes e README juntos.

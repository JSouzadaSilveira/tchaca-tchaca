# Tchaca Tchaca

Jogo de baralho online para 2 a 6 pessoas, cada uma do seu aparelho. O objetivo é terminar com a menor soma de pontos.

O motor de regras (`src/engine`) é TypeScript puro, com testes automatizados, e roda no servidor autoritativo do modo online (Fase 4 do plano, `docs/plano.md`).

## Como rodar

Precisa de Node.js 20.19 ou mais novo.

```bash
npm install
npm run dev
```

Abra o endereço que aparece no terminal (por padrão, `http://localhost:5173`).

| Comando              | O que faz                                                      |
| -------------------- | -------------------------------------------------------------- |
| `npm run dev`        | Sobe o cliente e o servidor online juntos                      |
| `npm run dev:client` | Só o cliente (Vite)                                            |
| `npm run dev:server` | Só o servidor online                                           |
| `npm test`           | Roda todos os testes uma vez                                   |
| `npm run build`      | Confere os tipos e gera `dist/` e o servidor em `dist-server/` |
| `npm start`          | Produção: um processo serve o cliente e o WebSocket            |
| `npm run lint`       | Procura problemas no código                                    |
| `npm run typecheck`  | Só confere os tipos                                            |

## Como jogar

1. Na tela inicial, preencha o seu nome (fica guardado no aparelho) e escolha: criar uma sala ou entrar com o código que o anfitrião compartilhou.
2. Antes da primeira ação vem a olhada inicial, que não é um turno: todos veem 2 das próprias cartas ao mesmo tempo. Quando o último termina de olhar, a rodada começa com o jogador sorteado.
3. No turno, escolha uma ação: virar a carta do monte, espiar uma carta ou pegar do descarte. Dá para jogar pelos botões do painel ou direto na mesa — clique no monte, numa carta oculta da sua mão ou no topo do descarte.
4. Depois de agir, passe a vez ou peça tchaca-tchaca.

A tela "Como jogar", dentro do jogo, explica as regras completas.

## Regras implementadas

- Dois baralhos (104 cartas). Ás vale 1, os números valem o valor da carta, Valete e Dama valem 10 e Rei vale 0.
- Uma carta do monte é virada para começar o descarte. O primeiro jogador já pode pegá-la no primeiro turno.
- Cada jogador recebe 4 cartas e olha 2 delas no início da rodada. A olhada não é um turno e todos olham ao mesmo tempo; ver as duas cartas já conclui a olhada, sem confirmação. A rodada começa quando todos terminam, com o jogador sorteado.
- **Comprar carta:** só quem virou vê a carta. Trocando, ela entra na mão em segredo e a carta que sai vai à vista para o descarte; descartando, ela entra no descarte à vista.
- **Espiar:** o jogador compra uma carta e a descarta direto, e olha uma carta própria que estava virada para baixo.
- **Pegar do descarte:** a carta do topo vai para a mão no lugar de uma carta, que vai para o descarte.
- **Tchaca-tchaca:** pede-se depois da ação do turno. Cada outro jogador joga um turno. Quem pediu zera se tiver a menor soma (vale empate) e dobra os pontos se não tiver.
- **Monte vazio:** o descarte, menos a carta do topo, é embaralhado e vira o novo monte.

Pontos que o plano não define e foram assumidos. Ajuste se não for assim:

- Quem começa é sorteado na primeira rodada e avança uma posição a cada rodada.
- Ninguém mais pode pedir tchaca-tchaca durante a última volta.
- Se a liderança empatar quando o limite é atingido, todos jogam mais uma rodada.
- A pontuação-limite padrão é 50, com opções 25, 50, 100 ou outro valor.

O modo online assumiu decisões próprias:

- **Tempo por turno**: o anfitrião escolhe na criação da sala — 15/30/60 segundos, outro valor ou sem limite (padrão: 30). O prazo vale para cada turno de jogo (do início até passar a vez) e para concluir a própria olhada inicial.
- **Tempo esgotado, a vez é pulada**: quem demora perde o turno sem virar carta. Se já havia virado (fase de decisão), a carta virada é descartada e a vez passa. Na olhada, as espiadas que faltavam a quem foi pulado caem em cartas ao acaso — todo mundo começa a rodada sabendo 2 cartas. Um pulo nunca pede tchaca-tchaca, e a volta final pode ser fechada por pulos. Quem desconecta também tem os turnos pulados no prazo — reconectar mostra os pulos no histórico.
- Fora da vez, o jogador continua vendo a mesa e a própria mão, com um aviso de quem está na vez e o cronômetro; os controles só ficam ativos para quem está na vez.
- Depois de uma rodada, qualquer jogador conectado pode pedir a próxima.
- No fim do jogo, a sala vira um pós-jogo: todos veem o placar final e apertam "Continuar" quando quiserem outra partida (e podem sair da sala). Quando todos os lugares estiverem prontos, o servidor começa a partida seguinte com os mesmos lugares e o placar zerado.
- As salas vivem na memória do processo: reiniciar o servidor encerra as partidas em andamento.

## O jogo online

Cada pessoa joga do próprio aparelho, numa sala com código.

Para rodar:

- Em desenvolvimento, `npm run dev` sobe o cliente (Vite) e o servidor juntos; o cliente fala com o servidor pelo caminho `/ws`, que o Vite repassa ao servidor via proxy. `npm run dev:client` e `npm run dev:server` sobem só um dos dois.
- Em produção, `npm run build` gera o cliente em `dist/` e o servidor em `dist-server/`, e `npm start` sobe um único processo que serve os dois. A porta vem da variável `PORT` (padrão 8787), e `/healthz` responde ao healthcheck.

Como funciona:

- O anfitrião cria a sala, escolhe a pontuação-limite (padrão 50) e recebe um código de 4 caracteres para compartilhar. Os outros entram com o código.
- O estado do jogo nunca sai do servidor. Cada conexão recebe a visão pública e a própria visão de jogador, montadas pelo `viewFor` do motor, como um snapshot completo a cada evento.
- O servidor ignora o `playerId` que vem na ação e usa o lugar da conexão: ninguém joga no lugar de outro.
- Cada lugar da sala tem um token, entregue na entrada e guardado no `localStorage` do aparelho. Se a conexão cair, o cliente reconecta com o mesmo token e volta ao seu lugar. Desconectar durante o jogo não remove o jogador: a rodada espera por ele, e os demais veem "X desconectou".
- Em partida, o botão "Abandonar partida" (canto inferior esquerdo) tira a pessoa da mesa com confirmação: o lugar fica vazio, a vez que era dele passa na hora e quem fica termina a partida. Se sobrar só uma pessoa conectada, a sala se encerra para todos.
- As decisões de jogo assumidas para esta versão estão na lista de "Regras implementadas" acima.

O servidor impõe limites: um ping de vida a cada 30 segundos, mensagens de no máximo 4KB, 20 mensagens por segundo por conexão, até 100 salas e 300 conexões. Salas vazias são descartadas depois de 5 minutos no lobby ou de 10 minutos em jogo sem ninguém conectado.

## Estrutura

```
src/
├─ engine/    Regras do jogo. TypeScript puro: não usa React nem recursos do navegador.
├─ protocol/  Mensagens que atravessam a rede, o único vocabulário entre cliente e servidor.
├─ server/    Servidor autoritativo: salas, sessões e WebSocket.
├─ app/       Interface (React): lobby, sala e mesa do jogo online.
└─ i18n/      Todos os textos, em português.
```

- O motor devolve um estado novo a cada jogada. `viewFor(state, playerId)`, em `src/engine/view.ts`, monta a visão de cada jogador: as cartas que ele não deveria ver nem existem nessa visão.
- A interface só é desenhada a partir dessa visão. É o que permite ao servidor do modo online mandar, por conexão, a visão de cada jogador.
- Os testes do motor ficam em `src/engine/__tests__` e incluem 300 partidas completas jogadas por um jogador que escolhe jogadas ao acaso. Os da interface ficam em `src/app/__tests__`; os do servidor, em `src/server/__tests__`, incluem a privacidade verificada na conexão: nenhum payload entregue a um cliente traz carta que ele não possa ver.
- Para quem desenvolve com IA, `CLAUDE.md` na raiz traz as orientações do projeto; `docs/plano.md`, o plano de fases.

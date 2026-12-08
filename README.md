# Tchaca Tchaca

Jogo de baralho para 2 a 6 pessoas, no mesmo aparelho ou online. O objetivo é terminar com a menor soma de pontos.

Este projeto cobre as Fases 1 e 2 do plano (`docs/plano.md`): o motor de regras em TypeScript puro, com testes automatizados, e o protótipo no mesmo aparelho que serve para validar as regras em partidas reais. A Fase 4, o modo online com servidor autoritativo, está em implementação.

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

1. Escolha o número de jogadores (2 a 6), os nomes e a pontuação-limite.
2. Antes da primeira ação vem a olhada inicial, que não é um turno: no motor, todos olham ao mesmo tempo. No mesmo aparelho isso vira fila — com o aparelho na mão, cada jogador vê 2 das próprias cartas, conclui e passa para o próximo pendente.
3. Passe o aparelho de mão em mão. Cada jogador só vê as próprias cartas depois de tocar em "Sou {nome}". Quando o último conclui, a rodada começa com o jogador sorteado.
4. No turno, escolha uma ação: virar a carta do monte, espiar uma carta ou pegar do descarte.
5. Depois de agir, passe a vez ou peça tchaca-tchaca.

A tela "Como jogar", dentro do jogo, explica as regras completas.

## Regras implementadas

- Dois baralhos (104 cartas). Ás vale 1, os números valem o valor da carta, Valete e Dama valem 10 e Rei vale 0.
- Uma carta do monte é virada para começar o descarte. O primeiro jogador já pode pegá-la no primeiro turno.
- Cada jogador recebe 4 cartas e olha 2 delas no início da rodada. A olhada não é um turno e todos olham ao mesmo tempo (no mesmo aparelho, um de cada vez, passando o aparelho). A rodada começa quando todos concluem, com o jogador sorteado.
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
- **Tempo esgotado, a vez é pulada**: quem demora perde o turno sem virar carta. Se já havia virado (fase de decisão), a carta virada é descartada e a vez passa. Na olhada, quem é pulado mantém as cartas viradas para baixo. Um pulo nunca pede tchaca-tchaca, e a volta final pode ser fechada por pulos. Quem desconecta também tem os turnos pulados no prazo — reconectar mostra os pulos no histórico.
- Fora da vez, o jogador continua vendo a mesa e a própria mão, com um aviso de quem está na vez e o cronômetro; os controles só ficam ativos para quem está na vez.
- Depois de uma rodada, qualquer jogador conectado pode pedir a próxima.
- No fim do jogo, o anfitrião pode começar outra partida com os mesmos jogadores.
- As salas vivem na memória do processo: reiniciar o servidor encerra as partidas em andamento.

## Modo online

O mesmo jogo, cada pessoa no seu aparelho. O modo no mesmo aparelho continua como era; na tela inicial há um botão "Jogar online".

Para rodar:

- Em desenvolvimento, `npm run dev` sobe o cliente (Vite) e o servidor juntos; o cliente fala com o servidor pelo caminho `/ws`, que o Vite repassa ao servidor via proxy. `npm run dev:client` e `npm run dev:server` sobem só um dos dois.
- Em produção, `npm run build` gera o cliente em `dist/` e o servidor em `dist-server/`, e `npm start` sobe um único processo que serve os dois. A porta vem da variável `PORT` (padrão 8787), e `/healthz` responde ao healthcheck.

Como funciona:

- O anfitrião cria a sala, escolhe a pontuação-limite (padrão 50) e recebe um código de 4 caracteres para compartilhar. Os outros entram com o código.
- O estado do jogo nunca sai do servidor. Cada conexão recebe a visão pública e a própria visão de jogador, montadas pelo `viewFor` do motor, como um snapshot completo a cada evento.
- O servidor ignora o `playerId` que vem na ação e usa o lugar da conexão: ninguém joga no lugar de outro.
- Cada lugar da sala tem um token, entregue na entrada e guardado no `localStorage` do aparelho. Se a conexão cair, o cliente reconecta com o mesmo token e volta ao seu lugar. Desconectar durante o jogo não remove o jogador: a rodada espera por ele, e os demais veem "X desconectou".
- As decisões de jogo assumidas para esta versão estão na lista de "Regras implementadas" acima.

O servidor impõe limites: um ping de vida a cada 30 segundos, mensagens de no máximo 4KB, 20 mensagens por segundo por conexão, até 100 salas e 300 conexões. Salas vazias são descartadas depois de 5 minutos no lobby ou de 10 minutos em jogo sem ninguém conectado.

## Estrutura

```
src/
├─ engine/    Regras do jogo. TypeScript puro: não usa React nem recursos do navegador.
├─ protocol/  Mensagens que atravessam a rede, o único vocabulário entre cliente e servidor.
├─ server/    Servidor autoritativo: salas, sessões e WebSocket.
├─ app/       Interface (React): o jogo no mesmo aparelho e o modo online.
└─ i18n/      Todos os textos, em português.
```

- O motor devolve um estado novo a cada jogada. `viewFor(state, playerId)`, em `src/engine/view.ts`, monta a visão de cada jogador: as cartas que ele não deveria ver nem existem nessa visão.
- A interface só é desenhada a partir dessa visão. É o que permite ao servidor do modo online mandar, por conexão, a visão de cada jogador.
- Os testes do motor ficam em `src/engine/__tests__` e incluem 300 partidas completas jogadas por um jogador que escolhe jogadas ao acaso. Os da interface ficam em `src/app/__tests__`; os do servidor, em `src/server/__tests__`, incluem a privacidade verificada na conexão: nenhum payload entregue a um cliente traz carta que ele não possa ver.
- Para quem desenvolve com IA, `CLAUDE.md` na raiz traz as orientações do projeto; `docs/plano.md`, o plano de fases.

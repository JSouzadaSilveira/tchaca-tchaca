# Tchaca Tchaca

Jogo de baralho para 4 a 6 pessoas, jogado no mesmo aparelho. O objetivo é terminar com a menor soma de pontos.

Este projeto cobre as Fases 1 e 2 do plano (rascunho em `docs/plano.md`): o motor de regras em TypeScript puro, com testes automatizados, e um protótipo jogável que serve para validar as regras em partidas reais.

## Como rodar

Precisa de Node.js 20.19 ou mais novo.

```bash
npm install
npm run dev
```

Abra o endereço que aparece no terminal (por padrão, `http://localhost:5173`).

| Comando           | O que faz                                               |
| ----------------- | ------------------------------------------------------- |
| `npm run dev`     | Abre o jogo para jogar                                  |
| `npm test`        | Roda todos os testes uma vez                            |
| `npm run build`   | Confere os tipos e gera a versão de produção em `dist/` |
| `npm run lint`    | Procura problemas no código                             |
| `npm run typecheck` | Só confere os tipos                                   |

## Como jogar

1. Escolha o número de jogadores (4 a 6), os nomes e a pontuação-limite.
2. Antes da primeira ação vem a olhada inicial, que não é um turno: com o aparelho na mão, cada jogador vê 2 das próprias cartas e passa adiante. Quem começa a rodada olha por último e joga em seguida.
3. Passe o aparelho de mão em mão. Cada jogador só vê as próprias cartas depois de tocar em "Sou {nome}".
4. No turno, escolha uma ação: virar a carta do monte, espiar uma carta ou pegar do descarte.
5. Depois de agir, passe a vez ou peça tchaca-tchaca.

A tela "Como jogar", dentro do jogo, explica as regras completas.

## Regras implementadas

- Dois baralhos (104 cartas). Ás vale 1, os números valem o valor da carta, Valete e Dama valem 10 e Rei vale 0.
- Uma carta do monte é virada para começar o descarte. O primeiro jogador já pode pegá-la no primeiro turno.
- Cada jogador recebe 4 cartas e olha 2 delas no início da rodada. A olhada não é um turno: todos olham antes da primeira ação, e quem começa a rodada olha por último e já joga.
- **Virar do monte:** a carta aparece para todos. Quem virou troca por uma carta da mão ou a descarta.
- **Espiar:** o jogador compra uma carta e a descarta direto, e olha uma carta própria que estava virada para baixo.
- **Pegar do descarte:** a carta do topo vai para a mão no lugar de uma carta, que vai para o descarte.
- **Tchaca-tchaca:** pede-se depois da ação do turno. Cada outro jogador joga um turno. Quem pediu zera se tiver a menor soma (vale empate) e dobra os pontos se não tiver.
- **Monte vazio:** o descarte, menos a carta do topo, é embaralhado e vira o novo monte.

Pontos que o plano não define e foram assumidos. Ajuste se não for assim:

- Quem começa é sorteado na primeira rodada e avança uma posição a cada rodada.
- Ninguém mais pode pedir tchaca-tchaca durante a última volta.
- Se a liderança empatar quando o limite é atingido, todos jogam mais uma rodada.
- A pontuação-limite padrão é 50, com opções 25, 50, 100 ou outro valor.

## Estrutura

```
src/
├─ engine/   Regras do jogo. TypeScript puro: não usa React nem recursos do navegador.
├─ app/      Protótipo no mesmo aparelho (React).
└─ i18n/     Todos os textos, em português.
```

- O motor devolve um estado novo a cada jogada. `viewFor(state, playerId)`, em `src/engine/view.ts`, monta a visão de cada jogador: as cartas que ele não deveria ver nem existem nessa visão.
- A interface só é desenhada a partir dessa visão. Isso permite que, na Fase 4, o servidor mande a mesma visão para cada jogador.
- Os testes do motor ficam em `src/engine/__tests__` e incluem 300 partidas completas jogadas por um jogador que escolhe jogadas ao acaso. Os testes da interface ficam em `src/app/__tests__`.
- Para quem desenvolve com IA, `CLAUDE.md` na raiz traz as orientações do projeto; `docs/plano.md`, o plano de fases.

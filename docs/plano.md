# Plano de fases

> **Rascunho.** O plano original não está no repositório: este documento foi
> reconstruído a partir das pistas no README e nos comentários do código.
> Confira as fases abaixo e corrija o que estiver errado ou faltando.

## Fase 1 — Motor de regras (concluída)

Motor em TypeScript puro em `src/engine/`, sem React nem recursos do navegador:

- `createGame` e `applyAction` como funções puras: cada jogada devolve um estado novo ou lança `RuleError`.
- `viewFor(state, playerId)` monta a visão de cada jogador sem as cartas que ele não deve ver.
- Cobertura em `src/engine/__tests__`, incluindo 300 partidas completas jogadas ao acaso e a verificação de que nenhuma visão vaza carta privada (`checkNoLeak`).

## Fase 2 — Protótipo no mesmo aparelho (concluída)

Protótipo jogável em `src/app/` para validar as regras em partidas reais:

- Quatro a seis pessoas passam um único aparelho de mão em mão; cada uma só vê as próprias cartas depois de tocar em "Sou {nome}".
- A privacidade fica em `GameProvider` (quem está com o aparelho) e `HotSeatShell` (qual tela mostrar); fora da vez, a tela não tem nenhuma carta.
- Todos os textos em `src/i18n/pt-BR.ts`.

## Fase 3 — Experiência e acabamento (planejada)

O plano original previa uma fase entre o protótipo e o jogo online; o
levantamento e o roteiro dela estão em [`plano-ui-ux.md`](./plano-ui-ux.md):
placar contínuo responsivo (com botão no celular), mesa para telas grandes,
criação de partida partindo da identificação do jogador e o polimento visual —
tipografia própria, movimento dirigido e acessibilidade — sem perder a cara de
jogo de mesa que a identidade atual já tem.

## Fase 4 — Jogo online com servidor autoritativo (em implementação)

O README diz: "na Fase 4, o servidor manda a mesma visão para cada jogador".
O motor já foi desenhado para isso — é o motivo das fronteiras da arquitetura.
O desenho abaixo está fechado; a implementação está em andamento:

- **Servidor** (`src/server/`): Node autoritativo num processo único que, em produção, também serve o `dist/` estático via `sirv`, na porta `process.env.PORT ?? 8787`, com `/healthz` para healthcheck. `rooms.ts` concentra toda a lógica de salas, `session.ts` é a cola entre o WebSocket e as salas, `main.ts` é o processo. Importa só `engine` e `protocol`.
- **Transporte**: WebSocket puro com a biblioteca `ws` (^8). Sem Socket.IO: impõe um protocolo próprio em cima do WebSocket, e o protocolo já é nosso, em `src/protocol`, sem dependência de plataforma. Sem SSE: cobre só um sentido (servidor → cliente), quando um único canal bidirecional basta. Sem PartyKit: plataforma gerenciada que fica de plano B.
- **Protocolo** (`src/protocol/`): os únicos tipos que atravessam a rede — `ClientMessage`, `ServerMessage`, `RoomView`, `GameSync`, `ErrorCode` — com guards de tipo. O cliente fala com o servidor exclusivamente por aqui; sem React nem DOM, exigência verificada em `.oxlintrc.json`.
- **Estado e visões**: o `GameState` nunca sai do servidor. Cada conexão recebe a `PublicView` mais a própria `PlayerView`, montadas pelo `viewFor` já existente, como snapshot completo a cada evento — sem diffs. As cartas alheias nem existem na mensagem, então não há segredo para proteger depois; `applyAction` revalida tudo no servidor, e o `playerId` da ação recebida é sobrescrito pelo do lugar da conexão.
- **Salas**: em memória (`Map`), com código de 4 caracteres.
- **Testes**: `src/server/__tests__/`, incluindo a privacidade verificada no fio — nenhum payload entregue a um cliente contém id de carta que ele não pode ver — e os do cliente online em `src/app/__tests__/online-*.test.tsx`. O motor e seus testes não mudam: a fronteira que a Fase 1 preparou é o que torna esta fase possível.

Os quatro pontos que o rascunho pedia definir, respondidos:

- **Transporte**: WebSocket puro com `ws`.
- **Sessões e reconexão**: cada lugar da sala tem um token gerado com `node:crypto`, entregue só na mensagem `joined` e guardado em `localStorage` (chave `tchaca-online:v1`); o cliente reconecta com `rejoin`, que substitui o socket antigo. Desconectar em jogo não remove o jogador: a rodada espera, e os demais veem "X desconectou".
- **Origem do `GameConfig`**: o anfitrião cria a sala escolhendo o `scoreLimit` (padrão 50); os jogadores da partida são os lugares da sala.
- **`Rng` do servidor**: vem de `node:crypto`; nos testes, injeta-se o `createSeededRng` do motor.

Limites operacionais: ping de vida a cada 30s, `maxPayload` de 4KB, 20 mensagens/s por conexão, no máximo 100 salas e 300 conexões; salas vazias são destruídas por GC (5 minutos no lobby, 10 minutos em jogo sem ninguém conectado). Reiniciar o processo derruba as salas — aceitável na v1 e documentado no README.

Ficou de fora da v1: persistência entre reinícios e chat. O timer de turno,
que chegou a ficar de fora, entrou: o anfitrião escolhe o tempo por turno na
criação da sala e quem deixa vencer tem a vez pulada pelo servidor (regra
detalhada no README).

## Regras assumidas

O plano não define alguns pontos do jogo e o protótipo assumiu escolhas — a
lista está no fim da seção "Regras implementadas" do `README.md` (quem começa
cada rodada, proibição de tchaca-tchaca na última volta, desempate no limite,
pontuação-limite padrão). Se o plano original disser algo diferente, mude motor,
testes e README juntos.

O modo online acrescentou decisões próprias, listadas junto das outras no
README: tempo por turno escolhido pelo anfitrião (pulo de quem deixa vencer,
inclusive na olhada inicial), próxima rodada pedida por qualquer jogador
conectado, nova partida pelo anfitrião no fim do jogo e salas em memória
(reiniciar o servidor encerra as partidas).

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

## Fase 3 — A definir

O plano original previa uma fase entre o protótipo e o jogo online, mas o que
exatamente ela cobre não está documentado aqui. Candidatos prováveis: polimento
da experiência no mesmo aparelho (animações, layout responsivo, acessibilidade)
e deploy do protótipo. **Confirme antes de trabalhar nela.**

## Fase 4 — Jogo online com servidor autoritativo (rascunho)

O README diz: "na Fase 4, o servidor manda a mesma visão para cada jogador".
O motor já foi desenhado para isso — é o motivo das fronteiras da arquitetura:

- O servidor guarda o `GameState` e aplica as ações dos clientes com `applyAction`, que valida tudo e recusa jogada ilegal ou fora da vez com `RuleError`: um cliente não confiável não consegue fazer nada que as regras não permitam.
- Cada cliente recebe só `viewFor(state, playerId)`; as cartas alheias nem existem na mensagem, então não há segredo para proteger depois.
- Os únicos tipos que atravessam a rede são `Action` (cliente → servidor), a `PlayerView` e, se houver, os `PublicEvent`s do histórico (servidor → cliente).
- O motor continua sem imports de React ou DOM, exigência verificada em `.oxlintrc.json`.

O que a fase ainda precisa definir: transporte (por exemplo, WebSocket),
sessões e reconexão, onde nasce o `GameConfig` e como o `Rng` do servidor é
compartilhado nos testes.

## Regras assumidas

O plano não define alguns pontos do jogo e o protótipo assumiu escolhas — a
lista está no fim da seção "Regras implementadas" do `README.md` (quem começa
cada rodada, proibição de tchaca-tchaca na última volta, desempate no limite,
pontuação-limite padrão). Se o plano original disser algo diferente, mude motor,
testes e README juntos.

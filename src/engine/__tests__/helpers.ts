// Utilitários dos testes: jogadores, cartas e estados prontos para cada fase.
import {
  HAND_SIZE,
  TOTAL_CARDS,
  applyAction,
  createGame,
  createSeededRng,
  isPublicPhase,
  legalActions,
  RuleError,
  viewFor,
  type Card,
  type GameState,
  type Rank,
  type Rng,
  type Suit,
} from '..'

export function makePlayers(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    name: `Jogador ${index + 1}`,
  }))
}

export function card(rank: Rank, suit: Suit, deck = 0): Card {
  return { id: `${deck}-${suit}-${rank}`, suit, rank }
}

/** Partida recém-criada, na fase de distribuição. */
export function newGame(playerCount = 4, scoreLimit = 50, seed = 1): GameState {
  return createGame(
    { players: makePlayers(playerCount), scoreLimit },
    createSeededRng(seed),
  )
}

export function indexOf(state: GameState, playerId: string): number {
  const index = state.players.findIndex((player) => player.id === playerId)
  if (index === -1) {
    throw new Error(`Jogador desconhecido: "${playerId}".`)
  }
  return index
}

export function actorId(state: GameState): string {
  const actor = state.players[state.actorIndex]
  if (!actor) throw new Error('Não há jogador da vez.')
  return actor.id
}

export function topOf(pile: Card[]): Card {
  const top = pile[pile.length - 1]
  if (!top) throw new Error('Pilha vazia.')
  return top
}

/** Passa pela distribuição: cada jogador olha as cartas 0 e 1; a segunda já conclui. Sai na fase `turn`. */
export function finishSetup(state: GameState, rng: Rng = createSeededRng(3)): GameState {
  let current = state
  while (current.phase === 'setup') {
    const [action] = legalActions(current)
    current = applyAction(current, action, rng)
  }
  return current
}

/** Partida nova, já com as olhadas do início feitas. Sai no primeiro turno. */
export function gameAtFirstTurn(playerCount = 4, scoreLimit = 50, seed = 1): GameState {
  return finishSetup(newGame(playerCount, scoreLimit, seed), createSeededRng(seed + 1000))
}

const RANK_OF: Record<number, Rank> = {
  1: 'A',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
}

/** Mão de 4 cartas que soma exatamente `points`, de 0 a 40. */
export function handOf(points: number): Card[] {
  if (points === 40) {
    return (['spades', 'hearts', 'diamonds', 'clubs'] as const).map((suit) => card('10', suit))
  }
  const tens = Math.floor(points / 10)
  const rest = points - tens * 10
  const cards: Card[] = []
  for (let index = 0; index < tens; index++) cards.push(card('10', 'hearts', index))
  if (rest > 0) cards.push(card(RANK_OF[rest], 'clubs'))
  const padding: Suit[] = ['hearts', 'diamonds', 'spades', 'clubs']
  while (cards.length < HAND_SIZE) cards.push(card('K', padding[cards.length % 4]))
  return cards
}

/** Coloca `playerId` como jogador da vez e como primeiro da rodada. */
export function actorIs(state: GameState, playerId: string): GameState {
  const index = indexOf(state, playerId)
  return { ...state, actorIndex: index, firstPlayerIndex: index }
}

export interface HandSpec {
  cards: Card[]
  /** Posições que o dono já viu. Por padrão, 0 e 1. */
  known?: number[]
}

/** Troca as mãos por cartas escolhidas, para testar pontuação e regras. */
export function setHands(state: GameState, hands: HandSpec[]): GameState {
  return {
    ...state,
    players: state.players.map((player, index) => {
      const spec = hands[index]
      const known = spec.known ?? [0, 1]
      return {
        ...player,
        hand: spec.cards.map((c, slot) => ({ card: c, knownByOwner: known.includes(slot) })),
      }
    }),
  }
}

/** O jogador da vez faz uma ação que não troca nenhuma carta da mão. Sai na fase `turn-end`. */
export function actQuietly(state: GameState, rng: Rng = createSeededRng(7)): GameState {
  const who = actorId(state)
  const peek = legalActions(state).find((action) => action.type === 'peek')
  if (peek) {
    state = applyAction(state, peek, rng)
  } else {
    state = applyAction(state, { type: 'flip', playerId: who }, rng)
    state = applyAction(state, { type: 'discard-flipped', playerId: who }, rng)
  }
  return state
}

/** O jogador da vez age sem trocar a mão e passa a vez. */
export function skipTurn(state: GameState, rng: Rng = createSeededRng(7)): GameState {
  const who = actorId(state)
  return applyAction(actQuietly(state, rng), { type: 'end-turn', playerId: who }, rng)
}

/** O jogador da vez age sem trocar a mão e pede tchaca-tchaca. */
export function callTchaca(state: GameState, rng: Rng = createSeededRng(7)): GameState {
  const who = actorId(state)
  return applyAction(actQuietly(state, rng), { type: 'tchaca', playerId: who }, rng)
}

/** Passa o turno de todo mundo até a rodada acabar. */
export function finishRound(state: GameState, rng: Rng = createSeededRng(7)): GameState {
  let current = state
  let steps = 0
  while (current.phase !== 'round-over' && current.phase !== 'game-over') {
    current = skipTurn(current, rng)
    steps += 1
    if (steps > 12) throw new Error('A rodada não terminou.')
  }
  return current
}

export function scores(state: GameState): number[] {
  return state.players.map((player) => player.score)
}

/** Rodada aberta com `p1` na vez e mãos que somam `points`, na ordem da mesa. */
export function openedRound(points: number[], scoreLimit = 50): GameState {
  const first = gameAtFirstTurn(points.length, scoreLimit)
  return setHands(actorIs(first, 'p1'), points.map((total) => ({ cards: handOf(total) })))
}

/** Joga a rodada até o fim: quem está na vez pede tchaca-tchaca e os demais passam. */
export function playRound(state: GameState): GameState {
  return finishRound(callTchaca(state))
}

/** Abre a rodada seguinte com mãos que somam `points`. */
export function nextRoundWith(state: GameState, points: number[]): GameState {
  const opened = finishSetup(applyAction(state, { type: 'next-round' }, createSeededRng(11)))
  return setHands(opened, points.map((total) => ({ cards: handOf(total) })))
}

/** Código do erro de regra lançado por `fn`, ou undefined se nada for lançado. */
export function errorCode(fn: () => unknown): string | undefined {
  try {
    fn()
  } catch (error) {
    if (error instanceof RuleError) return error.code
    throw error
  }
  return undefined
}

/** Ids de todas as cartas que estão na mesa: monte, descarte, carta virada e mãos. */
export function cardIdsOnTable(state: GameState): string[] {
  return [
    ...state.drawPile,
    ...state.discardPile,
    ...(state.flipped ? [state.flipped] : []),
    ...state.players.flatMap((player) => player.hand.map((slot) => slot.card)),
  ].map((c) => c.id)
}

/** Confere as invariáveis de uma partida real: 104 cartas sem repetição e mãos com 4 cartas. */
export function checkTableInvariants(state: GameState): void {
  const ids = cardIdsOnTable(state)
  if (ids.length !== TOTAL_CARDS) {
    throw new Error(`Há ${ids.length} cartas na mesa; deveriam ser ${TOTAL_CARDS}.`)
  }
  if (new Set(ids).size !== TOTAL_CARDS) {
    throw new Error('Há carta repetida na mesa.')
  }
  for (const player of state.players) {
    if (player.hand.length !== HAND_SIZE) {
      throw new Error(`${player.name} tem ${player.hand.length} cartas na mão.`)
    }
  }
}

function collectCardIds(value: unknown, into: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectCardIds(item, into)
    return
  }
  if (value === null || typeof value !== 'object') return
  const record = value as Record<string, unknown>
  const looksLikeCard =
    typeof record.id === 'string' &&
    typeof record.suit === 'string' &&
    typeof record.rank === 'string'
  if (looksLikeCard) {
    into.add(record.id as string)
    return
  }
  for (const item of Object.values(record)) collectCardIds(item, into)
}

/** Ids das cartas que qualquer pessoa na mesa pode conhecer, porque são públicas. */
export function publicCardIds(state: GameState): Set<string> {
  const ids = new Set<string>()
  for (const event of state.log) collectCardIds(event, ids)
  if (state.discardPile.length > 0) ids.add(topOf(state.discardPile).id)
  // A carta virada NÃO é pública: a compra do monte é privada — quem virou a
  // vê na própria visão, e só a torna pública ao descartá-la (vira o topo).
  if (state.roundResult) collectCardIds(state.roundResult, ids)
  return ids
}

/**
 * Confere que a visão de cada jogador não cita nenhuma carta que ele não
 * deveria ver: as dele que estão para baixo e todas as dos adversários,
 * exceto as que já são públicas.
 */
export function checkNoLeak(state: GameState): void {
  const publicIds = publicCardIds(state)
  const everythingIsPublic = isPublicPhase(state.phase)
  for (const viewer of state.players) {
    const json = JSON.stringify(viewFor(state, viewer.id))
    // Ids que o espectador já conhece legitimamente, pela própria mão.
    const knownIds = new Set(
      viewer.hand.filter((slot) => slot.knownByOwner).map((slot) => slot.card.id),
    )
    // A compra do monte é privada: a carta virada só pode aparecer na visão
    // de quem virou (o ator da fase decide). Em mesas sintéticas de teste o
    // mesmo id pode coincidir com carta que o espectador já conhece (na própria
    // mão) ou que já é pública por outro motivo — ids reais são únicos na mesa
    // (checkTableInvariants), então nenhuma dessas coincidências é vazamento.
    if (
      state.flipped &&
      !everythingIsPublic &&
      viewer.id !== state.players[state.actorIndex].id &&
      json.includes(state.flipped.id) &&
      !knownIds.has(state.flipped.id) &&
      !publicIds.has(state.flipped.id)
    ) {
      throw new Error(`A visão de ${viewer.name} revela a carta virada de outro jogador.`)
    }
    for (const owner of state.players) {
      owner.hand.forEach((slot, slotIndex) => {
        const maySee =
          everythingIsPublic ||
          publicIds.has(slot.card.id) ||
          (owner.id === viewer.id && slot.knownByOwner) ||
          // A citação de um id que o espectador já conhece da própria mão
          // é explicada por ela, seja qual for a mão dona na conferência.
          knownIds.has(slot.card.id) ||
          // O ator vê a carta que virou; se o id coincide com uma mão
          // alheia, é coincidência de fixture, não revelação.
          (state.flipped !== null &&
            state.flipped.id === slot.card.id &&
            viewer.id === state.players[state.actorIndex].id)
        if (!maySee && json.includes(slot.card.id)) {
          throw new Error(
            `A visão de ${viewer.name} revela a carta ${slot.card.id}, posição ${slotIndex} da mão de ${owner.name}.`,
          )
        }
      })
    }
  }
}

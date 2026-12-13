// Fase de setup: criação da partida, distribuição das cartas e a olhada
// inicial, que não é turno — todos agem ao mesmo tempo.
import { RuleError } from './errors'
import { buildDeck } from './deck'
import { shuffle, type Rng } from './rng'
import {
  HAND_SIZE,
  MAX_PLAYERS,
  MIN_PLAYERS,
  START_PEEKS,
  type Action,
  type Card,
  type GameConfig,
  type GameState,
  type PlayerState,
} from './types'

function validateConfig(config: GameConfig): void {
  const count = config.players.length
  if (!Number.isInteger(count) || count < MIN_PLAYERS || count > MAX_PLAYERS) {
    throw new RuleError(
      'invalid-config',
      `São necessários entre ${MIN_PLAYERS} e ${MAX_PLAYERS} jogadores; vieram ${count}.`,
    )
  }
  const ids = new Set<string>()
  for (const player of config.players) {
    if (!player.id) {
      throw new RuleError('invalid-config', 'Todo jogador precisa de um id.')
    }
    if (ids.has(player.id)) {
      throw new RuleError('invalid-config', `Id de jogador repetido: "${player.id}".`)
    }
    ids.add(player.id)
    if (!player.name.trim()) {
      throw new RuleError('invalid-config', 'Todo jogador precisa de um nome.')
    }
  }
  if (!Number.isInteger(config.scoreLimit) || config.scoreLimit < 1) {
    throw new RuleError('invalid-config', 'A pontuação-limite precisa ser um número inteiro positivo.')
  }
}

/** Embaralha os dois baralhos, entrega 4 cartas a cada jogador e devolve o resto, que vira o monte. */
export function deal(players: PlayerState[], rng: Rng): Card[] {
  const deck = shuffle(buildDeck(), rng)
  for (const player of players) {
    player.hand = []
  }
  for (let round = 0; round < HAND_SIZE; round++) {
    for (const player of players) {
      const card = deck.pop()
      if (!card) {
        throw new RuleError('deck-exhausted', 'Faltaram cartas para distribuir.')
      }
      player.hand.push({ card, knownByOwner: false })
    }
  }
  return deck
}

/**
 * Prepara a rodada que começa com o jogador de índice `firstPlayerIndex`. O
 * monte já foi embaralhado e distribuído: aqui uma carta dele é virada para
 * começar o descarte e a olhada inicial é marcada.
 */
export function startRound(state: GameState, firstPlayerIndex: number): void {
  state.phase = 'setup'
  state.firstPlayerIndex = firstPlayerIndex
  state.actorIndex = firstPlayerIndex
  state.setupPeeksLeft = state.players.map(() => START_PEEKS)
  state.setupDone = state.players.map(() => false)

  // O descarte começa com uma carta virada do monte, pública. Assim o primeiro
  // jogador, logo no primeiro turno, também pode pegá-la em vez de virar outra.
  const starter = state.drawPile.pop()
  if (!starter) {
    throw new RuleError('deck-exhausted', 'Faltou carta para começar o descarte.')
  }
  state.discardPile = [starter]
  state.log.push({ type: 'discard-start', card: starter })
}

/** Começa os turnos da rodada com o primeiro jogador. */
export function beginTurns(state: GameState): void {
  state.phase = 'turn'
  state.actorIndex = state.firstPlayerIndex
}

export function createGame(config: GameConfig, rng: Rng = Math.random): GameState {
  validateConfig(config)
  const players: PlayerState[] = config.players.map((player) => ({
    id: player.id,
    name: player.name,
    hand: [],
    score: 0,
  }))
  const drawPile = deal(players, rng)
  const firstPlayerIndex = Math.floor(rng() * players.length) % players.length
  const state: GameState = {
    players,
    scoreLimit: config.scoreLimit,
    round: 1,
    phase: 'setup',
    actorIndex: firstPlayerIndex,
    firstPlayerIndex,
    drawPile,
    discardPile: [],
    flipped: null,
    tchaca: null,
    setupPeeksLeft: [],
    setupDone: [],
    log: [],
    roundResult: null,
    history: [],
    winnerIds: [],
  }
  startRound(state, firstPlayerIndex)
  return state
}

/** Posições da mão que o dono ainda não viu. */
export function hiddenSlots(player: PlayerState): number[] {
  const slots: number[] = []
  player.hand.forEach((slot, index) => {
    if (!slot.knownByOwner) slots.push(index)
  })
  return slots
}

/** Jogadas de um jogador na olhada inicial: ver as cartas escondidas. */
export function setupActions(state: GameState, index: number): Action[] {
  const who = state.players[index].id
  if (state.setupDone[index]) return []
  return hiddenSlots(state.players[index]).map((slot) => ({
    type: 'setup-peek',
    playerId: who,
    slot,
  }))
}

/** Índice de quem age na olhada inicial, que não é turno: qualquer um pode agir. */
export function setupIndexOf(state: GameState, playerId: string): number {
  const index = state.players.findIndex((player) => player.id === playerId)
  if (index === -1) {
    throw new RuleError('unknown-player', `Jogador desconhecido: "${playerId}".`)
  }
  return index
}

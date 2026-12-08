// Regras do Tchaca Tchaca. Toda jogada é uma função pura: devolve um estado novo
// e nunca modifica o estado recebido.
import { handPoints } from './cards'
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
  type HandSlot,
  type Phase,
  type PlayerState,
  type RoundOutcome,
  type RoundRecord,
  type RoundRow,
  type RoundScoreRow,
} from './types'

/** Quantos eventos públicos o histórico guarda. */
const LOG_LIMIT = 60

export type RuleErrorCode =
  | 'invalid-config'
  | 'unknown-player'
  | 'not-your-turn'
  | 'wrong-phase'
  | 'invalid-slot'
  | 'card-already-known'
  | 'no-peeks-left'
  | 'peeks-pending'
  | 'setup-already-done'
  | 'empty-discard'
  | 'tchaca-already-called'
  | 'deck-exhausted'

/** Jogada que as regras não permitem. O código diz qual regra foi quebrada. */
export class RuleError extends Error {
  readonly code: RuleErrorCode

  constructor(code: RuleErrorCode, message: string) {
    super(message)
    this.name = 'RuleError'
    this.code = code
  }
}

export function isPublicPhase(phase: Phase): boolean {
  return phase === 'round-over' || phase === 'game-over'
}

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
function deal(players: PlayerState[], rng: Rng): Card[] {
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
function startRound(state: GameState, firstPlayerIndex: number): void {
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
function beginTurns(state: GameState): void {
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
function hiddenSlots(player: PlayerState): number[] {
  const slots: number[] = []
  player.hand.forEach((slot, index) => {
    if (!slot.knownByOwner) slots.push(index)
  })
  return slots
}

/** Jogadas de um jogador na olhada inicial: ver as cartas escondidas e concluir. */
function setupActions(state: GameState, index: number): Action[] {
  const who = state.players[index].id
  if (state.setupDone[index]) return []
  if (state.setupPeeksLeft[index] > 0) {
    return hiddenSlots(state.players[index]).map((slot) => ({
      type: 'setup-peek',
      playerId: who,
      slot,
    }))
  }
  return [{ type: 'setup-done', playerId: who }]
}

/**
 * O que quem está agindo pode fazer agora. A interface usa esta lista para
 * habilitar os controles. Com `playerId`, devolve uma lista vazia para quem
 * não está na vez — na olhada inicial, todos podem agir ao mesmo tempo.
 */
export function legalActions(state: GameState, playerId?: string): Action[] {
  if (state.phase === 'game-over') return []
  if (state.phase === 'round-over') {
    const known = playerId === undefined || state.players.some((player) => player.id === playerId)
    return known ? [{ type: 'next-round' }] : []
  }

  if (state.phase === 'setup') {
    // Sem jogador específico, a lista junta as jogadas de todos que ainda
    // têm olhada pendente, na ordem da mesa.
    const indexes =
      playerId === undefined
        ? state.players.map((_, index) => index)
        : [state.players.findIndex((player) => player.id === playerId)].filter(
            (index) => index !== -1,
          )
    return indexes.flatMap((index) => setupActions(state, index))
  }

  const actor = state.players[state.actorIndex]
  if (!actor || (playerId !== undefined && playerId !== actor.id)) return []
  const who = actor.id

  switch (state.phase) {
    case 'turn': {
      const actions: Action[] = [{ type: 'flip', playerId: who }]
      for (const slot of hiddenSlots(actor)) {
        actions.push({ type: 'peek', playerId: who, slot })
      }
      if (state.discardPile.length > 0) {
        for (let slot = 0; slot < HAND_SIZE; slot++) {
          actions.push({ type: 'take-discard', playerId: who, slot })
        }
      }
      return actions
    }
    case 'decide': {
      const actions: Action[] = [{ type: 'discard-flipped', playerId: who }]
      for (let slot = 0; slot < HAND_SIZE; slot++) {
        actions.push({ type: 'keep-flipped', playerId: who, slot })
      }
      return actions
    }
    case 'turn-end': {
      const actions: Action[] = [{ type: 'end-turn', playerId: who }]
      if (!state.tchaca) actions.push({ type: 'tchaca', playerId: who })
      return actions
    }
  }
}

/** Cópia editável do estado. O estado recebido nunca é modificado. */
function draft(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      hand: player.hand.map((slot) => ({ ...slot })),
    })),
    drawPile: [...state.drawPile],
    discardPile: [...state.discardPile],
    setupPeeksLeft: [...state.setupPeeksLeft],
    setupDone: [...state.setupDone],
    log: [...state.log],
    // O array precisa ser próprio: o `endRound` não pode mexer no histórico
    // que o estado anterior ainda referencia. As linhas de dentro nunca
    // mudam depois de criadas, então a cópia rasa do array basta.
    history: [...state.history],
  }
}

/** Guarda no histórico só os eventos públicos mais recentes. */
function trimLog(state: GameState): void {
  if (state.log.length > LOG_LIMIT) {
    state.log.splice(0, state.log.length - LOG_LIMIT)
  }
}

function requireActor(state: GameState, action: { playerId: string }): number {
  const index = state.players.findIndex((player) => player.id === action.playerId)
  if (index === -1) {
    throw new RuleError('unknown-player', `Jogador desconhecido: "${action.playerId}".`)
  }
  if (index !== state.actorIndex) {
    throw new RuleError('not-your-turn', `Não é a vez de "${action.playerId}".`)
  }
  return index
}

/** Índice de quem age na olhada inicial, que não é turno: qualquer um pode agir. */
function setupIndexOf(state: GameState, playerId: string): number {
  const index = state.players.findIndex((player) => player.id === playerId)
  if (index === -1) {
    throw new RuleError('unknown-player', `Jogador desconhecido: "${playerId}".`)
  }
  return index
}

function requirePhase(state: GameState, ...phases: Phase[]): void {
  if (!phases.includes(state.phase)) {
    throw new RuleError(
      'wrong-phase',
      `Esta jogada não vale na fase "${state.phase}".`,
    )
  }
}

function requireSlot(player: PlayerState, slot: number): HandSlot {
  const handSlot = Number.isInteger(slot) ? player.hand[slot] : undefined
  if (!handSlot) {
    throw new RuleError('invalid-slot', `Posição de mão inválida: ${slot}.`)
  }
  return handSlot
}

/** A ação precisa de uma carta que o dono ainda não viu. */
function requireHiddenSlot(player: PlayerState, slot: number): void {
  const handSlot = requireSlot(player, slot)
  if (handSlot.knownByOwner) {
    throw new RuleError('card-already-known', 'Esta carta já está visível para o dono.')
  }
}

function requireFlipped(state: GameState): Card {
  if (!state.flipped) {
    throw new RuleError('wrong-phase', 'Não há carta virada na mesa.')
  }
  return state.flipped
}

/**
 * Tira a carta do topo do monte. Se o monte estiver vazio, o descarte (menos a
 * carta do topo) é embaralhado e vira o novo monte.
 */
function drawCard(state: GameState, rng: Rng): Card {
  if (state.drawPile.length === 0) {
    if (state.discardPile.length <= 1) {
      throw new RuleError('deck-exhausted', 'Não há cartas para recompor o monte.')
    }
    const discardTop = state.discardPile[state.discardPile.length - 1]
    state.drawPile = shuffle(state.discardPile.slice(0, -1), rng)
    state.discardPile = [discardTop]
    state.log.push({ type: 'reshuffle', drawCount: state.drawPile.length })
  }
  const card = state.drawPile.pop()
  if (!card) {
    throw new RuleError('deck-exhausted', 'O monte estava vazio.')
  }
  return card
}

/** Passa a vez. Se a volta do tchaca-tchaca chegou a quem pediu, a rodada acaba. */
function passTurn(state: GameState): void {
  state.actorIndex = (state.actorIndex + 1) % state.players.length
  const nextActor = state.players[state.actorIndex]
  if (state.tchaca && nextActor.id === state.tchaca.callerId) {
    endRound(state)
  } else {
    state.phase = 'turn'
  }
}

/** Revela as mãos, lança os pontos no placar e decide se a partida acabou. */
function endRound(state: GameState): void {
  const callerIndex = state.players.findIndex((player) => player.id === state.tchaca?.callerId)
  if (callerIndex === -1 || !state.tchaca) {
    throw new RuleError('wrong-phase', 'A rodada só acaba depois de um tchaca-tchaca.')
  }
  const callerId = state.tchaca.callerId

  const points = state.players.map((player) =>
    handPoints(player.hand.map((slot) => slot.card)),
  )
  const lowest = Math.min(...points)
  // Empate na menor soma conta a favor de quem pediu.
  const callerIsLowest = points[callerIndex] === lowest

  const rows: RoundRow[] = state.players.map((player, index) => {
    const isCaller = index === callerIndex
    const outcome: RoundOutcome = isCaller ? (callerIsLowest ? 'zero' : 'double') : 'normal'
    const scored = outcome === 'zero' ? 0 : outcome === 'double' ? points[index] * 2 : points[index]
    return {
      playerId: player.id,
      name: player.name,
      hand: player.hand.map((slot) => slot.card),
      points: points[index],
      scored,
      total: player.score + scored,
      outcome,
      isCaller,
    }
  })
  state.players.forEach((player, index) => {
    player.score = rows[index].total
  })

  const totals = rows.map((row) => row.total)
  const lowestTotal = Math.min(...totals)
  const leaders = state.players.filter((_, index) => totals[index] === lowestTotal).map((p) => p.id)
  const limitReached = totals.some((total) => total >= state.scoreLimit)

  const roundResult = {
    round: state.round,
    callerId,
    rows,
    tiebreak: limitReached && leaders.length > 1,
  }
  state.roundResult = roundResult
  // O histórico é a rodada sem as cartas: sobra o que é público por definição.
  // Array novo, nunca push: o estado anterior ainda referencia o array antigo.
  const record: RoundRecord = {
    round: state.round,
    callerId,
    rows: rows.map(
      ({ hand: _hand, ...scoreRow }: RoundRow): RoundScoreRow => scoreRow,
    ),
    tiebreak: roundResult.tiebreak,
  }
  state.history = [...state.history, record]
  state.tchaca = null
  state.flipped = null
  if (limitReached && leaders.length === 1) {
    state.phase = 'game-over'
    state.winnerIds = leaders
  } else {
    state.phase = 'round-over'
  }
}

/**
 * Aplica uma jogada e devolve o estado novo. Jogada inválida lança um
 * `RuleError` e deixa o estado recebido intacto.
 */
export function applyAction(state: GameState, action: Action, rng: Rng = Math.random): GameState {
  const next = draft(state)

  switch (action.type) {
    // Olhada inicial: todos veem 2 das suas cartas ao mesmo tempo, cada um por
    // si. Não é um turno e não há ordem.
    case 'setup-peek': {
      const index = setupIndexOf(next, action.playerId)
      requirePhase(next, 'setup')
      if (next.setupDone[index]) {
        throw new RuleError('setup-already-done', 'A sua olhada do início da rodada já acabou.')
      }
      if (next.setupPeeksLeft[index] <= 0) {
        throw new RuleError('no-peeks-left', 'As suas olhadas do início da rodada já acabaram.')
      }
      requireHiddenSlot(next.players[index], action.slot)
      next.players[index].hand[action.slot].knownByOwner = true
      next.setupPeeksLeft[index] -= 1
      next.log.push({ type: 'setup-peek', playerId: action.playerId, slot: action.slot })
      break
    }
    // Conclui a própria olhada. Quando o último conclui, a rodada começa.
    case 'setup-done': {
      const index = setupIndexOf(next, action.playerId)
      requirePhase(next, 'setup')
      if (next.setupPeeksLeft[index] > 0) {
        throw new RuleError('peeks-pending', 'Ainda faltam olhadas neste início de rodada.')
      }
      if (next.setupDone[index]) {
        throw new RuleError('setup-already-done', 'A sua olhada do início da rodada já acabou.')
      }
      next.setupDone[index] = true
      next.log.push({ type: 'setup-done', playerId: action.playerId })
      if (next.setupDone.every(Boolean)) beginTurns(next)
      break
    }

    // Ação 1: vira a carta do monte, que fica à vista de todos.
    case 'flip': {
      requireActor(next, action)
      requirePhase(next, 'turn')
      // A compra é privada: ninguém além de quem virou conhece a carta, então
      // o evento público não a cita — quem descartar a torna pública de novo,
      // no topo do descarte.
      next.flipped = drawCard(next, rng)
      next.log.push({ type: 'flip', playerId: action.playerId })
      next.phase = 'decide'
      break
    }
    case 'keep-flipped': {
      const index = requireActor(next, action)
      requirePhase(next, 'decide')
      const replaced = requireSlot(next.players[index], action.slot)
      const kept = requireFlipped(next)
      next.discardPile.push(replaced.card)
      next.players[index].hand[action.slot] = { card: kept, knownByOwner: true }
      next.flipped = null
      next.log.push({
        type: 'keep-flipped',
        playerId: action.playerId,
        slot: action.slot,
        discarded: replaced.card,
      })
      next.phase = 'turn-end'
      break
    }
    case 'discard-flipped': {
      requireActor(next, action)
      requirePhase(next, 'decide')
      const flipped = requireFlipped(next)
      next.discardPile.push(flipped)
      next.flipped = null
      next.log.push({ type: 'discard-flipped', playerId: action.playerId, card: flipped })
      next.phase = 'turn-end'
      break
    }

    // Ação 2: avisa que vai olhar, compra e descarta obrigatoriamente, e
    // vira uma carta sua que estava para baixo. A carta olhada nunca é publicada.
    case 'peek': {
      const index = requireActor(next, action)
      requirePhase(next, 'turn')
      requireHiddenSlot(next.players[index], action.slot)
      next.log.push({ type: 'peek-announce', playerId: action.playerId })
      const drawn = drawCard(next, rng)
      next.discardPile.push(drawn)
      next.log.push({ type: 'peek-discard', playerId: action.playerId, card: drawn })
      next.players[index].hand[action.slot].knownByOwner = true
      next.log.push({ type: 'peek-reveal', playerId: action.playerId, slot: action.slot })
      next.phase = 'turn-end'
      break
    }

    // Ação 3: tira a carta do topo do descarte e põe na mão no lugar de uma carta.
    case 'take-discard': {
      const index = requireActor(next, action)
      requirePhase(next, 'turn')
      const replaced = requireSlot(next.players[index], action.slot)
      const taken = next.discardPile.pop()
      if (!taken) {
        throw new RuleError('empty-discard', 'O descarte está vazio.')
      }
      next.discardPile.push(replaced.card)
      next.players[index].hand[action.slot] = { card: taken, knownByOwner: true }
      next.log.push({
        type: 'take-discard',
        playerId: action.playerId,
        slot: action.slot,
        taken,
        discarded: replaced.card,
      })
      next.phase = 'turn-end'
      break
    }

    // Fim do turno: passar a vez ou pedir tchaca-tchaca.
    case 'end-turn': {
      requireActor(next, action)
      requirePhase(next, 'turn-end')
      passTurn(next)
      break
    }
    case 'tchaca': {
      requireActor(next, action)
      requirePhase(next, 'turn-end')
      if (next.tchaca) {
        throw new RuleError('tchaca-already-called', 'Já há um tchaca-tchaca em andamento.')
      }
      next.tchaca = { callerId: action.playerId }
      next.log.push({ type: 'tchaca', playerId: action.playerId })
      passTurn(next)
      break
    }

    // Nova rodada: o primeiro a jogar avança uma posição, uma carta é virada
    // para o descarte e a olhada recomeça.
    case 'next-round': {
      requirePhase(next, 'round-over')
      next.round += 1
      next.tchaca = null
      next.flipped = null
      next.roundResult = null
      next.drawPile = deal(next.players, rng)
      startRound(next, (next.firstPlayerIndex + 1) % next.players.length)
      break
    }
  }

  trimLog(next)
  return next
}

/**
 * Pula a vez de quem deixou o tempo acabar. Operação do servidor, que é quem
 * tem o relógio na mão: não é uma ação de jogador, por isso não aparece em
 * `legalActions` — nenhum cliente pode pedir pulo.
 *
 * Semântica por fase: na olhada inicial, desiste das olhadas restantes (as
 * cartas ficam viradas para baixo); no `turn` e no `turn-end`, a vez passa sem
 * jogada e sem pedir tchaca; no `decide` a carta virada já é pública e precisa
 * ir para algum lugar, então o pulo a descarta e a vez passa direto.
 */
export function forfeitTurn(state: GameState, playerId: string): GameState {
  const index = state.players.findIndex((player) => player.id === playerId)
  if (index === -1) {
    throw new RuleError('unknown-player', `Jogador desconhecido: "${playerId}".`)
  }
  const next = draft(state)

  if (next.phase === 'setup') {
    if (next.setupDone[index]) {
      throw new RuleError('setup-already-done', 'A sua olhada do início da rodada já acabou.')
    }
    next.setupPeeksLeft[index] = 0
    next.setupDone[index] = true
    next.log.push({ type: 'look-forfeit', playerId })
    if (next.setupDone.every(Boolean)) beginTurns(next)
    trimLog(next)
    return next
  }

  if (next.phase === 'round-over' || next.phase === 'game-over') {
    throw new RuleError('wrong-phase', `Não há vez a pular na fase "${next.phase}".`)
  }
  if (index !== next.actorIndex) {
    throw new RuleError('not-your-turn', `Não é a vez de "${playerId}".`)
  }

  const discarded = next.phase === 'decide' ? requireFlipped(next) : null
  if (discarded) {
    next.discardPile.push(discarded)
    next.flipped = null
  }
  next.log.push(
    discarded ? { type: 'turn-forfeit', playerId, discarded } : { type: 'turn-forfeit', playerId },
  )
  passTurn(next)
  trimLog(next)
  return next
}

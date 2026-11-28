import { describe, expect, it } from 'vitest'
import {
  applyAction,
  createGame,
  createSeededRng,
  legalActions,
  type Action,
  type GameState,
} from '..'
import { checkNoLeak, checkTableInvariants, makePlayers } from './helpers'

/** Pontuação-limite das partidas simuladas. */
const SCORE_LIMIT = 50
/** Acima deste número de jogadas, a partida é considerada travada. */
const STEP_LIMIT = 80_000
/**
 * Nas partidas de rodada longa, ninguém pede tchaca-tchaca na primeira rodada
 * antes deste número de turnos. Isso esvazia o monte e força o embaralhamento
 * do descarte.
 */
const LONG_ROUND_TURNS = 800
/** As dez jogadas do jogo, para conferir que todas foram exercitadas. */
const ALL_ACTION_TYPES: Action['type'][] = [
  'setup-peek',
  'setup-done',
  'flip',
  'keep-flipped',
  'discard-flipped',
  'peek',
  'take-discard',
  'end-turn',
  'tchaca',
  'next-round',
]

interface GameStats {
  steps: number
  reshuffles: number
  rounds: number
}

/**
 * Joga uma partida do início ao fim com um jogador que escolhe jogadas ao acaso
 * entre as permitidas. Depois de cada jogada confere as cartas da mesa e a
 * visão de todos os jogadores.
 */
function playGame(
  playerCount: number,
  seed: number,
  longFirstRound: boolean,
  usedTypes: Set<Action['type']>,
): GameStats {
  const rng = createSeededRng(seed * 7919 + playerCount)
  let state: GameState = createGame(
    { players: makePlayers(playerCount), scoreLimit: SCORE_LIMIT },
    rng,
  )
  const stats: GameStats = { steps: 0, reshuffles: 0, rounds: 1 }
  let turnsThisRound = 0
  let lastScores = state.players.map(() => 0)

  while (state.phase !== 'game-over') {
    checkTableInvariants(state)
    checkNoLeak(state)

    const options = legalActions(state)
    if (options.length === 0) throw new Error(`Partida travada na fase "${state.phase}".`)
    let action = options[Math.floor(rng() * options.length)]

    if (action.type === 'end-turn' || action.type === 'tchaca') {
      turnsThisRound += 1
      // O pedido só depende da decisão daqui, não da jogada sorteada.
      const call = options.find((option) => option.type === 'tchaca')
      const pass = options.find((option) => option.type === 'end-turn')
      const mustCall = longFirstRound && state.round === 1 && turnsThisRound >= LONG_ROUND_TURNS
      const mayCall = !longFirstRound || state.round > 1
      const wantsCall = mustCall || (mayCall && rng() < 0.5)
      action = (wantsCall && call) || pass || action
    }

    const before = state
    const snapshot = stats.steps % 50 === 0 ? structuredClone(state) : null
    const needsReshuffle =
      before.drawPile.length === 0 &&
      (action.type === 'flip' || action.type === 'peek')
    if (needsReshuffle) {
      if (before.discardPile.length <= 1) {
        throw new Error('Monte vazio com uma carta ou nenhuma no descarte.')
      }
      stats.reshuffles += 1
    }

    state = applyAction(state, action, rng)
    usedTypes.add(action.type)

    // Toda jogada deixa o estado anterior intacto.
    if (snapshot && JSON.stringify(before) !== JSON.stringify(snapshot)) {
      throw new Error(`A jogada "${action.type}" modificou o estado recebido.`)
    }
    if (needsReshuffle) {
      // O topo do descarte fica de fora do novo monte, e uma carta é comprada.
      const keptTop = state.discardPile[0]
      const oldTop = before.discardPile[before.discardPile.length - 1]
      if (state.drawPile.length !== before.discardPile.length - 2 || keptTop !== oldTop) {
        throw new Error('A recomposição do monte não seguiu a regra.')
      }
    }
    state.players.forEach((player, index) => {
      if (player.score < lastScores[index]) throw new Error('O placar de um jogador diminuiu.')
    })
    lastScores = state.players.map((player) => player.score)
    if (state.round !== before.round) {
      stats.rounds += 1
      turnsThisRound = 0
    }

    stats.steps += 1
    if (stats.steps > STEP_LIMIT) throw new Error('A partida não terminou.')
  }

  checkTableInvariants(state)
  checkNoLeak(state)
  if (state.winnerIds.length !== 1) throw new Error('Deveria haver um único vencedor.')
  const finalScores = state.players.map((player) => player.score)
  const winnerIndex = state.players.findIndex((player) => player.id === state.winnerIds[0])
  const winnerScore = finalScores[winnerIndex]
  finalScores.forEach((score, index) => {
    if (index !== winnerIndex && score <= winnerScore) {
      throw new Error('O vencedor não é quem tem menos pontos.')
    }
  })
  if (!finalScores.some((score) => score >= SCORE_LIMIT)) {
    throw new Error('A partida terminou antes de alguém atingir o limite.')
  }
  if (longFirstRound && stats.reshuffles === 0) {
    throw new Error('A rodada longa deveria ter esvaziado o monte.')
  }
  return stats
}

describe('partidas completas com jogador aleatório', () => {
  // Duas partidas em cada dez têm a primeira rodada longa, para esvaziar o monte.
  it.each([4, 5, 6])('%i jogadores: 100 partidas do início ao fim', (playerCount) => {
    const usedTypes = new Set<Action['type']>()
    let reshuffles = 0
    let steps = 0

    for (let seed = 1; seed <= 100; seed++) {
      const stats = playGame(playerCount, seed, seed % 10 === 0, usedTypes)
      reshuffles += stats.reshuffles
      steps += stats.steps
    }

    expect([...usedTypes].sort()).toEqual([...ALL_ACTION_TYPES].sort())
    // As 10 partidas de rodada longa esvaziam o monte pelo menos uma vez cada.
    expect(reshuffles).toBeGreaterThanOrEqual(10)
    expect(steps).toBeGreaterThan(0)
  }, 180_000)

  it('as partidas são reproduzíveis com a mesma semente', () => {
    const first = playGame(4, 123, false, new Set())
    const second = playGame(4, 123, false, new Set())

    expect(second).toEqual(first)
  })
})

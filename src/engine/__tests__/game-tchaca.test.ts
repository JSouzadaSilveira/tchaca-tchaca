import { describe, expect, it } from 'vitest'
import { applyAction, legalActions, type GameState } from '..'
import {
  actorId,
  actQuietly,
  callTchaca,
  errorCode,
  handOf,
  openedRound,
  playRound,
  scores,
  skipTurn,
} from './helpers'

/** Pontos de cada jogador na rodada padrão de 4 jogadores, na ordem da mesa. */
const POINTS = [1, 20, 40, 14]
/** O mesmo, estendido para 5 e 6 jogadores. */
const POINTS_UP_TO_SIX = [...POINTS, 7, 3]

function summarize(state: GameState) {
  return state.roundResult?.rows.map((row) => ({
    id: row.playerId,
    points: row.points,
    scored: row.scored,
    total: row.total,
    outcome: row.outcome,
    isCaller: row.isCaller,
  }))
}

describe('tchaca-tchaca', () => {
  it('só se pede depois da ação do turno', () => {
    const state = openedRound(POINTS)
    expect(legalActions(state).map((action) => action.type)).not.toContain('tchaca')
    expect(errorCode(() => applyAction(state, { type: 'tchaca', playerId: 'p1' }))).toBe(
      'wrong-phase',
    )

    const acted = actQuietly(state)
    expect(legalActions(acted).map((action) => action.type)).toEqual(['end-turn', 'tchaca'])
  })

  it('quem pediu pode passar a vez sem pedir', () => {
    const state = openedRound(POINTS)
    const next = applyAction(actQuietly(state), { type: 'end-turn', playerId: 'p1' })

    expect(next.tchaca).toBeNull()
    expect(next.phase).toBe('turn')
    expect(next.actorIndex).toBe(1)
  })

  it('a rodada acaba exatamente quando a vez volta para quem pediu', () => {
    let state = callTchaca(openedRound(POINTS))

    expect(state.tchaca).toEqual({ callerId: 'p1' })
    expect(state.phase).toBe('turn')
    for (const expected of ['p2', 'p3', 'p4']) {
      expect(actorId(state)).toBe(expected)
      state = skipTurn(state)
    }

    expect(state.phase).toBe('round-over')
    expect(state.tchaca).toBeNull()
    expect(state.roundResult?.callerId).toBe('p1')
  })

  it.each([4, 5, 6])('com %i jogadores, cada um dos outros joga um turno', (count) => {
    let state = callTchaca(openedRound(POINTS_UP_TO_SIX.slice(0, count)))
    let turns = 0
    while (state.phase === 'turn') {
      state = skipTurn(state)
      turns += 1
    }
    expect(turns).toBe(count - 1)
    expect(state.phase).toBe('round-over')
  })

  it('ninguém mais pode pedir durante a volta final', () => {
    // p1 pediu; p2 é quem joga agora.
    const state = callTchaca(openedRound(POINTS))
    expect(actorId(state)).toBe('p2')

    const acted = actQuietly(state)
    expect(legalActions(acted).map((action) => action.type)).toEqual(['end-turn'])
    expect(errorCode(() => applyAction(acted, { type: 'tchaca', playerId: 'p2' }))).toBe(
      'tchaca-already-called',
    )
  })
})

describe('pontos de quem pediu', () => {
  it('quem pediu com a menor soma zera, e os outros somam a mão', () => {
    const state = playRound(openedRound(POINTS))

    expect(summarize(state)).toEqual([
      { id: 'p1', points: 1, scored: 0, total: 0, outcome: 'zero', isCaller: true },
      { id: 'p2', points: 20, scored: 20, total: 20, outcome: 'normal', isCaller: false },
      { id: 'p3', points: 40, scored: 40, total: 40, outcome: 'normal', isCaller: false },
      { id: 'p4', points: 14, scored: 14, total: 14, outcome: 'normal', isCaller: false },
    ])
    expect(scores(state)).toEqual([0, 20, 40, 14])
  })

  it('empate na menor soma também zera; o outro empatado pontua normalmente', () => {
    const state = playRound(openedRound([1, 1, 40, 14]))

    expect(summarize(state)).toEqual([
      { id: 'p1', points: 1, scored: 0, total: 0, outcome: 'zero', isCaller: true },
      { id: 'p2', points: 1, scored: 1, total: 1, outcome: 'normal', isCaller: false },
      { id: 'p3', points: 40, scored: 40, total: 40, outcome: 'normal', isCaller: false },
      { id: 'p4', points: 14, scored: 14, total: 14, outcome: 'normal', isCaller: false },
    ])
  })

  it('quem pediu sem a menor soma dobra os pontos', () => {
    const state = playRound(openedRound([10, 1, 40, 14]))

    expect(summarize(state)).toEqual([
      { id: 'p1', points: 10, scored: 20, total: 20, outcome: 'double', isCaller: true },
      { id: 'p2', points: 1, scored: 1, total: 1, outcome: 'normal', isCaller: false },
      { id: 'p3', points: 40, scored: 40, total: 40, outcome: 'normal', isCaller: false },
      { id: 'p4', points: 14, scored: 14, total: 14, outcome: 'normal', isCaller: false },
    ])
  })

  it('o resultado traz as mãos reveladas', () => {
    const state = playRound(openedRound(POINTS))
    const hands = state.roundResult?.rows.map((row) => row.hand)

    expect(hands).toEqual(POINTS.slice(0, 4).map((points) => handOf(points)))
  })
})

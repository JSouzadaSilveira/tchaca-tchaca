import { describe, expect, it } from 'vitest'
import { RuleError, applyAction, type Card, type GameState } from '..'
import {
  actorId,
  card,
  checkTableInvariants,
  errorCode,
  gameAtFirstTurn,
  topOf,
} from './helpers'

const byId = (a: Card, b: Card) => a.id.localeCompare(b.id)

/** Mesa com o monte vazio e um descarte escolhido. */
function emptyDraw(discard: Card[]): GameState {
  return { ...gameAtFirstTurn(), drawPile: [], discardPile: discard }
}

// O topo do descarte é o rei; as outras três podem ir para o monte.
const DISCARD = [
  card('2', 'hearts'),
  card('7', 'clubs'),
  card('J', 'spades'),
  card('K', 'diamonds'),
]
const KING = DISCARD[3]

describe('monte vazio', () => {
  it('ao virar: o descarte menos o topo é embaralhado e vira o novo monte', () => {
    const state = emptyDraw(DISCARD)
    const next = applyAction(state, { type: 'flip', playerId: actorId(state) })

    if (!next.flipped) throw new Error('A carta virada deveria existir.')
    expect([next.flipped, ...next.drawPile].sort(byId)).toEqual(DISCARD.slice(0, 3).sort(byId))
    expect(next.drawPile).toHaveLength(2)
    // A carta do topo fica onde está.
    expect(next.discardPile).toEqual([KING])
    expect(next.log.slice(-2).map((event) => event.type)).toEqual(['reshuffle', 'flip'])
    expect(next.log.slice(-2)[0]).toEqual({ type: 'reshuffle', drawCount: 3 })
  })

  it('ao espiar: o descarte menos o topo é embaralhado e vira o novo monte', () => {
    const state = emptyDraw(DISCARD)
    const next = applyAction(state, { type: 'peek', playerId: actorId(state), slot: 2 })
    const drawn = topOf(next.discardPile)

    expect([drawn, ...next.drawPile].sort(byId)).toEqual(DISCARD.slice(0, 3).sort(byId))
    expect(next.drawPile).toHaveLength(2)
    // O rei continua no descarte, com a carta comprada em cima.
    expect(next.discardPile.slice(0, -1)).toEqual([KING])
    expect(next.discardPile).toHaveLength(2)
    expect(next.log.slice(-4).map((event) => event.type)).toEqual([
      'peek-announce',
      'reshuffle',
      'peek-discard',
      'peek-reveal',
    ])
  })

  it('com carta no monte, nada é embaralhado', () => {
    const state = gameAtFirstTurn()
    const next = applyAction(state, { type: 'flip', playerId: actorId(state) })

    expect(next.log.some((event) => event.type === 'reshuffle')).toBe(false)
    expect(topOf(next.drawPile)).toEqual(state.drawPile.at(-2))
  })

  it('o monte pode esvaziar mais de uma vez na mesma rodada', () => {
    const game = emptyDraw(DISCARD)
    const playerId = actorId(game)
    const first = applyAction(game, { type: 'flip', playerId })
    const discarded = applyAction(first, { type: 'discard-flipped', playerId })
    const passed = applyAction(discarded, { type: 'end-turn', playerId })

    // O monte da primeira recomposição vai todo para o descarte de novo.
    const again: GameState = {
      ...passed,
      drawPile: [],
      discardPile: [...passed.discardPile, ...passed.drawPile],
    }
    const second = applyAction(again, { type: 'flip', playerId: actorId(again) })

    if (!second.flipped) throw new Error('A carta virada deveria existir.')
    expect([second.flipped, ...second.drawPile].sort(byId)).toEqual(
      again.discardPile.slice(0, -1).sort(byId),
    )
    expect(second.discardPile).toEqual([topOf(again.discardPile)])
    expect(second.log.filter((event) => event.type === 'reshuffle')).toHaveLength(2)
  })

  it('pegar do descarte não mexe no monte, mesmo vazio', () => {
    const state = emptyDraw(DISCARD)
    const next = applyAction(state, { type: 'take-discard', playerId: actorId(state), slot: 0 })

    expect(next.drawPile).toEqual([])
    expect(next.log.some((event) => event.type === 'reshuffle')).toBe(false)
  })

  it('numa mesa de verdade, o embaralhamento não perde nem duplica carta', () => {
    // O monte inteiro de uma partida de 6 jogadores é movido para o descarte.
    const game = gameAtFirstTurn(6)
    const state: GameState = {
      ...game,
      drawPile: [],
      discardPile: [...game.discardPile, ...game.drawPile],
    }
    const next = applyAction(state, { type: 'flip', playerId: actorId(state) })

    checkTableInvariants(next)
    // O topo do descarte fica de fora do novo monte, e uma carta é comprada.
    expect(next.drawPile).toHaveLength(state.discardPile.length - 2)
    expect(next.discardPile).toHaveLength(1)
    expect(topOf(next.discardPile)).toEqual(topOf(state.discardPile))
  })

  it.each([
    ['sem carta no descarte', []],
    ['com uma carta só no descarte', [KING]],
  ])('sem o que comprar (%s), a jogada é recusada', (_label, pile) => {
    const state = emptyDraw(pile)

    expect(() => applyAction(state, { type: 'flip', playerId: actorId(state) })).toThrow(RuleError)
    expect(errorCode(() => applyAction(state, { type: 'flip', playerId: actorId(state) }))).toBe(
      'deck-exhausted',
    )
    expect(state.drawPile).toEqual([])
    expect(state.discardPile).toEqual(pile)
  })
})

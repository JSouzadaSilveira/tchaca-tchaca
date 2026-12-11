import { describe, expect, it } from 'vitest'
import {
  applyAction,
  legalActions,
  publicView,
  viewFor,
  type GameState,
  type Rank,
  type Suit,
} from '..'
import {
  actorId,
  callTchaca,
  card,
  checkNoLeak,
  finishRound,
  gameAtFirstTurn,
  setHands,
  skipTurn,
  topOf,
} from './helpers'

const RANK_CYCLE: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const SUIT_CYCLE: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs']

/** Mesa em que cada jogador tem 4 cartas diferentes e já viu as posições 0 e 1. */
function table(): GameState {
  // Limite alto para estas mãos nunca encerrarem a partida.
  const base = gameAtFirstTurn(4, 1000)
  let next = 0
  const draw = () => {
    const index = next++
    return card(
      RANK_CYCLE[index % 13],
      SUIT_CYCLE[index % 4],
      Math.floor(index / 13) % 2,
    )
  }
  return setHands(base, base.players.map(() => ({ cards: [draw(), draw(), draw(), draw()] })))
}

const others = (state: GameState, playerId: string) =>
  state.players.filter((player) => player.id !== playerId)

describe('visão do jogador', () => {
  it('mostra para cada jogador só as cartas que ele já viu', () => {
    const state = table()
    for (const player of state.players) {
      const view = viewFor(state, player.id)

      expect(view.me.id).toBe(player.id)
      expect(view.me.score).toBe(player.score)
      expect(view.me.hand).toEqual(
        player.hand.map((slot) =>
          slot.knownByOwner ? { kind: 'known', card: slot.card } : { kind: 'hidden' },
        ),
      )
      expect(view.me.hand.filter((slot) => slot.kind === 'known')).toHaveLength(2)
    }
  })

  it('a carta que o dono ainda não viu nem existe na visão dele', () => {
    const state = table()
    const hidden = state.players[0].hand[2].card
    const view = viewFor(state, 'p1')

    expect(view.me.hand[2]).toEqual({ kind: 'hidden' })
    expect(JSON.stringify(view)).not.toContain(hidden.id)
  })

  it('os adversários aparecem sem mão: só id, nome, placar, marcação de vez e contagem de cartas vistas', () => {
    const state = table()
    const view = viewFor(state, 'p1')

    expect(view.players).toHaveLength(4)
    for (const other of view.players) {
      expect(Object.keys(other).sort()).toEqual(['id', 'isActor', 'knownCount', 'name', 'score'])
      expect(other.knownCount).toBe(2)
    }
    expect(view.players.filter((player) => player.isActor).map((player) => player.id)).toEqual([
      actorId(state),
    ])
  })

  it('knownCount acompanha quantas cartas cada jogador já viu sem revelar quais são', () => {
    let state = table()
    const actor = state.players[state.actorIndex]
    state = applyAction(state, { type: 'peek', playerId: actor.id, slot: 2 })
    state = applyAction(state, { type: 'end-turn', playerId: actor.id })

    const nextActor = state.players[state.actorIndex]
    state = applyAction(state, { type: 'take-discard', playerId: nextActor.id, slot: 0 })

    const view = publicView(state)
    expect(view.players.find((player) => player.id === actor.id)?.knownCount).toBe(3)
    expect(view.players.find((player) => player.id === nextActor.id)?.knownCount).toBe(2)
  })

  it('a carta dos adversários não aparece em nenhuma visão alheia', () => {
    const state = table()
    for (const viewer of state.players) {
      const json = JSON.stringify(viewFor(state, viewer.id))
      for (const owner of others(state, viewer.id)) {
        for (const slot of owner.hand) {
          expect(json).not.toContain(slot.card.id)
        }
      }
    }
  })

  it('a visão pública não tem mão nenhuma', () => {
    const state = table()
    const view = publicView(state)

    expect(view).not.toHaveProperty('me')
    const json = JSON.stringify(view)
    for (const player of state.players) {
      for (const slot of player.hand) {
        expect(json).not.toContain(slot.card.id)
      }
    }
  })

  it('monte, descarte e histórico são os mesmos para todos; a carta virada, só para quem virou', () => {
    let state = skipTurn(table())
    state = applyAction(state, { type: 'flip', playerId: actorId(state) })
    const flippedCard = state.flipped
    if (!flippedCard) throw new Error('A carta virada deveria existir.')

    for (const player of state.players) {
      const view = viewFor(state, player.id)
      expect(view.drawCount).toBe(state.drawPile.length)
      expect(view.discardTop).toEqual(topOf(state.discardPile))
      expect(view.discardCount).toBe(state.discardPile.length)
      expect(view.log).toEqual(state.log)
      expect(view.actorId).toBe(actorId(state))
      // A compra do monte é privada: quem virou vê a carta; os outros, null.
      if (player.id === actorId(state)) {
        expect(view.flipped).toEqual(flippedCard)
      } else {
        expect(view.flipped).toBeNull()
        expect(JSON.stringify(view)).not.toContain(flippedCard.id)
      }
    }
  })

  it('a carta que um adversário espiou continua escondida para os outros', () => {
    const start = table()
    const actor = start.players[start.actorIndex]
    const secret = actor.hand[2].card
    const state = applyAction(start, { type: 'peek', playerId: actor.id, slot: 2 })

    expect(viewFor(state, actor.id).me.hand[2]).toEqual({ kind: 'known', card: secret })
    for (const other of others(state, actor.id)) {
      const json = JSON.stringify(viewFor(state, other.id))
      // A carta que ele comprou e descartou é pública; a que olhou não.
      expect(json).toContain(topOf(state.discardPile).id)
      expect(json).not.toContain(secret.id)
    }
  })

  it('a carta que saiu da mão num troco pelo descarte fica pública', () => {
    const before = skipTurn(table())
    const actor = before.players[before.actorIndex]
    const leftHand = actor.hand[3].card
    const stillHidden = actor.hand[2].card
    const taken = topOf(before.discardPile)
    const state = applyAction(before, { type: 'take-discard', playerId: actor.id, slot: 3 })

    for (const other of others(state, actor.id)) {
      const json = JSON.stringify(viewFor(state, other.id))
      expect(json).toContain(leftHand.id)
      expect(json).toContain(taken.id)
      expect(json).not.toContain(stillHidden.id)
    }
  })

  it('cada jogador recebe só as jogadas que pode fazer agora', () => {
    const state = table()
    const actor = actorId(state)

    expect(viewFor(state, actor).legal).toEqual(legalActions(state, actor))
    for (const other of others(state, actor)) {
      expect(viewFor(state, other.id).legal).toEqual([])
    }
  })

  it('jogador desconhecido não tem visão', () => {
    expect(() => viewFor(table(), 'fantasma')).toThrow()
  })

  it('no fim da rodada, todas as mãos aparecem para todos e ninguém está na vez', () => {
    const state = finishRound(callTchaca(table()))
    expect(state.phase).toBe('round-over')
    const hands = state.players.map((player) => player.hand.map((slot) => slot.card))

    for (const player of state.players) {
      const view = viewFor(state, player.id)
      expect(view.roundResult?.rows.map((row) => row.hand)).toEqual(hands)
      expect(view.actorId).toBeNull()
      expect(view.players.every((entry) => !entry.isActor)).toBe(true)
    }
  })

  it('ao longo de uma rodada inteira, nenhuma visão revela carta escondida', () => {
    let state = table()
    const walk = (next: GameState) => {
      state = next
      checkNoLeak(state)
    }
    const quietTurn = () => {
      walk(applyAction(state, { type: 'peek', playerId: actorId(state), slot: 2 }))
      walk(applyAction(state, { type: 'end-turn', playerId: actorId(state) }))
    }

    walk(applyAction(state, { type: 'flip', playerId: actorId(state) }))
    walk(applyAction(state, { type: 'keep-flipped', playerId: actorId(state), slot: 3 }))
    walk(applyAction(state, { type: 'tchaca', playerId: actorId(state) }))
    quietTurn()
    walk(applyAction(state, { type: 'flip', playerId: actorId(state) }))
    walk(applyAction(state, { type: 'discard-flipped', playerId: actorId(state) }))
    walk(applyAction(state, { type: 'end-turn', playerId: actorId(state) }))
    quietTurn()

    expect(state.phase).toBe('round-over')
  })
})

import { describe, expect, it } from 'vitest'
import { HAND_SIZE, RuleError, applyAction, legalActions, type GameState } from '..'
import {
  actorId,
  actQuietly,
  errorCode,
  gameAtFirstTurn,
  setHands,
  topOf,
} from './helpers'

const who = (state: GameState) => actorId(state)
const handOf = (state: GameState) => state.players[state.actorIndex].hand

describe('ação 1: virar a carta do monte', () => {
  it('vira a carta do topo do monte para o próprio jogador: a compra é privada', () => {
    const state = gameAtFirstTurn()
    const top = topOf(state.drawPile)
    const next = applyAction(state, { type: 'flip', playerId: who(state) })

    expect(next.phase).toBe('decide')
    expect(next.flipped).toEqual(top)
    expect(next.drawPile).toHaveLength(state.drawPile.length - 1)
    // O evento público não cita a carta que só quem virou conhece.
    expect(next.log.at(-1)).toEqual({ type: 'flip', playerId: who(state) })
    expect(handOf(next)).toEqual(handOf(state))

    // O estado recebido não é modificado.
    expect(state.phase).toBe('turn')
    expect(state.flipped).toBeNull()
  })

  it('manter: a carta virada entra na posição escolhida e a antiga vai para o topo do descarte', () => {
    const game = gameAtFirstTurn()
    const flipped = applyAction(game, { type: 'flip', playerId: who(game) })
    const before = handOf(flipped)

    for (let slot = 0; slot < HAND_SIZE; slot++) {
      const next = applyAction(flipped, { type: 'keep-flipped', playerId: who(flipped), slot })
      const after = handOf(next)

      expect(after[slot]).toEqual({ card: flipped.flipped, knownByOwner: true })
      expect(topOf(next.discardPile)).toEqual(before[slot].card)
      expect(next.discardPile).toHaveLength(flipped.discardPile.length + 1)
      expect(after.filter((_, index) => index !== slot)).toEqual(
        before.filter((_, index) => index !== slot),
      )
      expect(next.flipped).toBeNull()
      expect(next.phase).toBe('turn-end')
    }
  })

  it('descartar: a carta virada vai para o topo do descarte e a mão fica como estava', () => {
    const game = gameAtFirstTurn()
    const flipped = applyAction(game, { type: 'flip', playerId: who(game) })
    const next = applyAction(flipped, { type: 'discard-flipped', playerId: who(flipped) })

    expect(topOf(next.discardPile)).toEqual(flipped.flipped)
    expect(handOf(next)).toEqual(handOf(flipped))
    expect(next.flipped).toBeNull()
    expect(next.phase).toBe('turn-end')
  })

  it('enquanto decide, só pode trocar por uma das 4 cartas ou descartar', () => {
    const game = gameAtFirstTurn()
    const flipped = applyAction(game, { type: 'flip', playerId: who(game) })
    const types = legalActions(flipped).map((action) => action.type)

    expect(types).toHaveLength(5)
    expect(types.filter((type) => type === 'keep-flipped')).toHaveLength(4)
    expect(types.filter((type) => type === 'discard-flipped')).toHaveLength(1)
    expect(errorCode(() => applyAction(flipped, { type: 'flip', playerId: who(flipped) }))).toBe(
      'wrong-phase',
    )
  })

  it('não dá para trocar nem descartar sem carta virada', () => {
    const state = gameAtFirstTurn()
    expect(
      errorCode(() => applyAction(state, { type: 'discard-flipped', playerId: who(state) })),
    ).toBe('wrong-phase')
    expect(
      errorCode(() => applyAction(state, { type: 'keep-flipped', playerId: who(state), slot: 0 })),
    ).toBe('wrong-phase')
  })
})

describe('ação 2: espiar', () => {
  it('compra uma carta, descarta direto e revela para o dono a carta escolhida', () => {
    const state = gameAtFirstTurn()
    const top = topOf(state.drawPile)
    const next = applyAction(state, { type: 'peek', playerId: who(state), slot: 2 })

    expect(next.drawPile).toHaveLength(state.drawPile.length - 1)
    expect(topOf(next.discardPile)).toEqual(top)
    expect(handOf(next)[2].card).toEqual(handOf(state)[2].card)
    expect(handOf(next).map((slot) => slot.knownByOwner)).toEqual([true, true, true, false])
    expect(next.phase).toBe('turn-end')

    // O estado recebido não é modificado.
    expect(handOf(state)[2].knownByOwner).toBe(false)
  })

  it('registra o aviso, o descarte e a posição olhada, sem citar a carta olhada', () => {
    const state = gameAtFirstTurn()
    const lookedAt = handOf(state)[3].card
    const next = applyAction(state, { type: 'peek', playerId: who(state), slot: 3 })

    expect(next.log.slice(-3)).toEqual([
      { type: 'peek-announce', playerId: who(state) },
      { type: 'peek-discard', playerId: who(state), card: topOf(state.drawPile) },
      { type: 'peek-reveal', playerId: who(state), slot: 3 },
    ])
    expect(JSON.stringify(next.log)).not.toContain(lookedAt.id)
  })

  it('só vale para carta que o dono ainda não viu', () => {
    const state = gameAtFirstTurn()
    expect(errorCode(() => applyAction(state, { type: 'peek', playerId: who(state), slot: 0 }))).toBe(
      'card-already-known',
    )
    expect(errorCode(() => applyAction(state, { type: 'peek', playerId: who(state), slot: 9 }))).toBe(
      'invalid-slot',
    )
  })

  it('quem já viu as quatro cartas não tem o que espiar', () => {
    const base = gameAtFirstTurn()
    const state = setHands(
      base,
      base.players.map((player) => ({
        cards: player.hand.map((slot) => slot.card),
        known: [0, 1, 2, 3],
      })),
    )

    // Sem carta virada para baixo, não há o que espiar; as outras ações continuam.
    const types = legalActions(state).map((action) => action.type)
    expect(types).not.toContain('peek')
    expect(new Set(types)).toEqual(new Set(['flip', 'take-discard']))
    expect(errorCode(() => applyAction(state, { type: 'peek', playerId: who(state), slot: 2 }))).toBe(
      'card-already-known',
    )
  })
})

describe('ação 3: pegar do descarte', () => {
  function afterSomeoneDiscards() {
    const game = gameAtFirstTurn()
    return applyAction(actQuietly(game), { type: 'end-turn', playerId: who(game) })
  }

  it('não funciona com o descarte vazio', () => {
    // O descarte começa com uma carta; este teste força o caso de estar vazio.
    const state = { ...gameAtFirstTurn(), discardPile: [] }
    expect(
      errorCode(() => applyAction(state, { type: 'take-discard', playerId: who(state), slot: 0 })),
    ).toBe('empty-discard')
    expect(legalActions(state).map((action) => action.type)).not.toContain('take-discard')
  })

  it('tira a carta do topo do descarte e põe na mão no lugar de uma carta', () => {
    const game = afterSomeoneDiscards()
    const taken = topOf(game.discardPile)
    const before = handOf(game)

    // A carta no topo do descarte é a que o jogador anterior comprou e descartou.
    expect(taken).toEqual(topOf(gameAtFirstTurn().drawPile))

    for (let slot = 0; slot < HAND_SIZE; slot++) {
      const next = applyAction(game, { type: 'take-discard', playerId: who(game), slot })
      const after = handOf(next)

      expect(after[slot]).toEqual({ card: taken, knownByOwner: true })
      expect(topOf(next.discardPile)).toEqual(before[slot].card)
      // Tirou uma carta do descarte e pôs outra no lugar.
      expect(next.discardPile).toHaveLength(game.discardPile.length)
      // O monte não é mexido.
      expect(next.drawPile).toHaveLength(game.drawPile.length)
      expect(next.phase).toBe('turn-end')
    }
  })

  it('aparece entre as jogadas assim que o descarte tem carta', () => {
    const types = legalActions(afterSomeoneDiscards()).map((action) => action.type)
    expect(types.filter((type) => type === 'take-discard')).toHaveLength(4)
  })
})

describe('vez', () => {
  it('passar a vez avança para o próximo jogador', () => {
    const game = gameAtFirstTurn()
    const next = applyAction(actQuietly(game), { type: 'end-turn', playerId: who(game) })

    expect(next.phase).toBe('turn')
    expect(next.actorIndex).toBe(game.actorIndex + 1)
  })

  it('a vez dá a volta na mesa', () => {
    const game = gameAtFirstTurn()
    const last = { ...game, actorIndex: game.players.length - 1 }
    const next = applyAction(actQuietly(last), { type: 'end-turn', playerId: who(last) })

    expect(next.actorIndex).toBe(0)
  })

  it('só quem está na vez pode agir', () => {
    const game = gameAtFirstTurn()
    const other = game.players[(game.actorIndex + 1) % game.players.length].id
    const acted = actQuietly(game)

    const attempts: Array<() => unknown> = [
      () => applyAction(game, { type: 'flip', playerId: other }),
      () => applyAction(game, { type: 'peek', playerId: other, slot: 2 }),
      () => applyAction(game, { type: 'take-discard', playerId: other, slot: 0 }),
      () => applyAction(game, { type: 'keep-flipped', playerId: other, slot: 0 }),
      () => applyAction(game, { type: 'discard-flipped', playerId: other }),
      () => applyAction(acted, { type: 'end-turn', playerId: other }),
      () => applyAction(acted, { type: 'tchaca', playerId: other }),
    ]
    for (const attempt of attempts) {
      expect(errorCode(attempt)).toBe('not-your-turn')
    }
    expect(legalActions(game, other)).toEqual([])
  })

  it('cada jogada vale só para a sua fase', () => {
    const game = gameAtFirstTurn()
    const flipped = applyAction(game, { type: 'flip', playerId: who(game) })
    const acted = actQuietly(game)

    expect(errorCode(() => applyAction(game, { type: 'end-turn', playerId: who(game) }))).toBe(
      'wrong-phase',
    )
    expect(errorCode(() => applyAction(game, { type: 'tchaca', playerId: who(game) }))).toBe(
      'wrong-phase',
    )
    expect(
      errorCode(() => applyAction(flipped, { type: 'peek', playerId: who(flipped), slot: 2 })),
    ).toBe('wrong-phase')
    expect(
      errorCode(() =>
        applyAction(flipped, { type: 'take-discard', playerId: who(flipped), slot: 0 }),
      ),
    ).toBe('wrong-phase')
    expect(errorCode(() => applyAction(acted, { type: 'flip', playerId: who(acted) }))).toBe(
      'wrong-phase',
    )
  })

  it('jogada inválida não modifica o estado', () => {
    const game = gameAtFirstTurn()
    const snapshot = structuredClone(game)

    expect(() => applyAction(game, { type: 'peek', playerId: who(game), slot: 0 })).toThrow(RuleError)
    expect(game).toEqual(snapshot)
  })

  it('jogador desconhecido é recusado', () => {
    const game = gameAtFirstTurn()
    expect(errorCode(() => applyAction(game, { type: 'flip', playerId: 'fantasma' }))).toBe(
      'unknown-player',
    )
  })
})

import { describe, expect, it } from 'vitest'
import {
  HAND_SIZE,
  RuleError,
  TOTAL_CARDS,
  applyAction,
  createGame,
  createSeededRng,
  legalActions,
  publicView,
  viewFor,
  type GameState,
} from '..'
import {
  actorId,
  cardIdsOnTable,
  errorCode,
  finishSetup,
  makePlayers,
  newGame,
  openedRound,
  playRound,
  topOf,
} from './helpers'

function createWith(players: { id: string; name: string }[], scoreLimit = 50) {
  return createGame({ players, scoreLimit }, createSeededRng(1))
}

describe('criação da partida', () => {
  it.each([4, 5, 6])('aceita %i jogadores', (count) => {
    const state = newGame(count)
    expect(state.players).toHaveLength(count)
    expect(state.phase).toBe('setup')
    expect(state.round).toBe(1)
  })

  it.each([0, 2, 3, 7, 10])('rejeita %i jogadores', (count) => {
    expect(() => newGame(count)).toThrow(RuleError)
    expect(errorCode(() => newGame(count))).toBe('invalid-config')
  })

  it('rejeita id de jogador repetido', () => {
    const players = makePlayers(4)
    players[1] = { ...players[1], id: players[0].id }
    expect(errorCode(() => createWith(players))).toBe('invalid-config')
  })

  it('rejeita jogador sem nome', () => {
    const players = makePlayers(4)
    players[2] = { ...players[2], name: '   ' }
    expect(errorCode(() => createWith(players))).toBe('invalid-config')
  })

  it.each([0, -5, 12.5])('rejeita pontuação-limite inválida: %s', (scoreLimit) => {
    expect(errorCode(() => newGame(4, scoreLimit))).toBe('invalid-config')
  })

  it('distribui 4 cartas para cada um e deixa o resto no monte', () => {
    for (const count of [4, 5, 6]) {
      const state = newGame(count)
      for (const player of state.players) {
        expect(player.hand).toHaveLength(HAND_SIZE)
        expect(player.hand.every((slot) => !slot.knownByOwner)).toBe(true)
        expect(player.score).toBe(0)
      }
      // Uma carta do monte é virada para começar o descarte.
      expect(state.drawPile).toHaveLength(104 - 4 * count - 1)
      expect(state.discardPile).toHaveLength(1)
      expect(state.flipped).toBeNull()
      expect(state.tchaca).toBeNull()
      expect(new Set(cardIdsOnTable(state)).size).toBe(TOTAL_CARDS)
    }
  })

  it('o descarte começa com uma carta do monte, virada e pública', () => {
    const state = newGame(5)
    const starter = state.discardPile[0]

    // Ela saiu do monte e é a primeira coisa registrada no histórico.
    expect(state.drawPile).not.toContain(starter)
    expect(state.log[0]).toEqual({ type: 'discard-start', card: starter })
    // Todos veem a mesma carta.
    for (const player of state.players) {
      expect(viewFor(state, player.id).discardTop).toEqual(starter)
    }
  })

  it('sorteia quem começa', () => {
    const firsts = new Set(
      Array.from({ length: 100 }, (_, seed) => newGame(4, 50, seed).firstPlayerIndex),
    )
    expect(firsts.size).toBe(4)
  })
})

describe('olhada inicial', () => {
  /** Quem está olhando vê a terceira e a quarta cartas. */
  function lookTwice(state: GameState): GameState {
    const who = actorId(state)
    const once = applyAction(state, { type: 'setup-peek', playerId: who, slot: 2 })
    return applyAction(once, { type: 'setup-peek', playerId: who, slot: 3 })
  }

  /** Passa o aparelho para o próximo da ordem. */
  function passDevice(state: GameState): GameState {
    return applyAction(state, { type: 'setup-done', playerId: actorId(state) })
  }

  it.each([4, 5, 6])(
    '%i jogadores: a olhada começa no jogador seguinte ao primeiro e termina nele',
    (count) => {
      const state = newGame(count)
      const first = state.firstPlayerIndex
      expect(state.phase).toBe('setup')
      expect(state.lookOrder).toEqual(
        Array.from({ length: count }, (_, offset) => (first + 1 + offset) % count),
      )
      expect(state.actorIndex).toBe((first + 1) % count)
      expect(state.setupPeeksLeft).toBe(2)
    },
  )

  it('cada jogador olha exatamente 2 cartas, sem repetir posição', () => {
    const game = newGame(4)
    const looker = actorId(game)

    let state = applyAction(game, { type: 'setup-peek', playerId: looker, slot: 0 })
    expect(state.setupPeeksLeft).toBe(1)
    expect(state.players[state.actorIndex].hand[0].knownByOwner).toBe(true)
    expect(state.players[state.actorIndex].hand[1].knownByOwner).toBe(false)

    state = applyAction(state, { type: 'setup-peek', playerId: looker, slot: 1 })
    expect(state.setupPeeksLeft).toBe(0)
    expect(state.phase).toBe('setup')
    expect(legalActions(state).map((action) => action.type)).toEqual(['setup-done'])
    expect(
      errorCode(() => applyAction(state, { type: 'setup-peek', playerId: looker, slot: 2 })),
    ).toBe('no-peeks-left')
  })

  it('não dá para olhar a mesma carta duas vezes', () => {
    const game = newGame(4)
    const looker = actorId(game)
    const state = applyAction(game, { type: 'setup-peek', playerId: looker, slot: 0 })
    expect(
      errorCode(() => applyAction(state, { type: 'setup-peek', playerId: looker, slot: 0 })),
    ).toBe('card-already-known')
  })

  it('não aceita posição fora da mão', () => {
    const game = newGame(4)
    const looker = actorId(game)
    for (const slot of [-1, 4, 1.5]) {
      expect(errorCode(() => applyAction(game, { type: 'setup-peek', playerId: looker, slot }))).toBe(
        'invalid-slot',
      )
    }
  })

  it('não dá para passar o aparelho antes das duas olhadas', () => {
    const game = newGame(4)
    const looker = actorId(game)
    const state = applyAction(game, { type: 'setup-peek', playerId: looker, slot: 2 })
    expect(errorCode(() => applyAction(state, { type: 'setup-done', playerId: looker }))).toBe(
      'peeks-pending',
    )
  })

  it('só quem está olhando pode agir', () => {
    const game = newGame(4)
    const other = game.players.find((player) => player.id !== actorId(game))?.id ?? ''
    expect(
      errorCode(() => applyAction(game, { type: 'setup-peek', playerId: other, slot: 0 })),
    ).toBe('not-your-turn')
    expect(
      errorCode(() => applyAction(game, { type: 'setup-peek', playerId: 'ninguem', slot: 0 })),
    ).toBe('unknown-player')
    expect(legalActions(game, other)).toEqual([])
  })

  it('depois de olhar, o aparelho passa ao próximo da ordem', () => {
    const game = newGame(5)

    let state = passDevice(lookTwice(game))
    expect(state.actorIndex).toBe(game.lookOrder[1])
    expect(state.setupPeeksLeft).toBe(2)
    expect(state.phase).toBe('setup')

    state = passDevice(lookTwice(state))
    expect(state.actorIndex).toBe(game.lookOrder[2])
  })

  it('todos olham antes da primeira ação, cada um duas cartas', () => {
    const game = newGame(5)
    let state = game
    const order: number[] = []

    while (state.phase === 'setup') {
      if (state.setupPeeksLeft === 2) order.push(state.actorIndex)
      const [action] = legalActions(state)
      state = applyAction(state, action, createSeededRng(3))
    }

    expect(order).toEqual(game.lookOrder)
    expect(state.phase).toBe('turn')
    expect(state.actorIndex).toBe(game.firstPlayerIndex)
    expect(
      state.players.every(
        (player) => player.hand.filter((slot) => slot.knownByOwner).length === 2,
      ),
    ).toBe(true)
  })

  it('o primeiro jogador olha por último e, na segunda olhada, já é a vez dele', () => {
    const game = newGame(4)
    const first = game.firstPlayerIndex
    expect(game.lookOrder[game.lookOrder.length - 1]).toBe(first)

    // Os outros três olham e passam o aparelho.
    let state = game
    while (state.lookPosition < state.lookOrder.length - 1) {
      state = passDevice(lookTwice(state))
    }
    expect(state.phase).toBe('setup')
    expect(state.actorIndex).toBe(first)
    expect(new Set(legalActions(state).map((action) => action.type))).toEqual(
      new Set(['setup-peek']),
    )

    const me = state.players[first].id
    state = applyAction(state, { type: 'setup-peek', playerId: me, slot: 0 })
    expect(state.phase).toBe('setup')
    expect(state.setupPeeksLeft).toBe(1)

    state = applyAction(state, { type: 'setup-peek', playerId: me, slot: 1 })
    // Não há passo para "terminar": acabou de olhar e já está na vez dele.
    expect(state.phase).toBe('turn')
    expect(state.actorIndex).toBe(first)
    expect(new Set(legalActions(state).map((action) => action.type))).toEqual(
      new Set(['flip', 'peek', 'take-discard']),
    )
    expect(errorCode(() => applyAction(state, { type: 'setup-done', playerId: me }))).toBe(
      'wrong-phase',
    )
  })

  it('no primeiro turno, o primeiro jogador já pode pegar a carta virada no início', () => {
    const game = newGame(4)
    const starter = game.discardPile[0]
    const first = game.players[game.firstPlayerIndex]

    const state = finishSetup(game)
    expect(state.phase).toBe('turn')
    expect(state.actorIndex).toBe(game.firstPlayerIndex)
    expect(legalActions(state).filter((action) => action.type === 'take-discard')).toHaveLength(4)

    const next = applyAction(state, { type: 'take-discard', playerId: first.id, slot: 0 })
    expect(next.players[next.actorIndex].hand[0]).toEqual({ card: starter, knownByOwner: true })
    // A carta que saiu da mão vira o topo do descarte, e o monte não é mexido.
    expect(topOf(next.discardPile)).toEqual(first.hand[0].card)
    expect(next.drawPile).toHaveLength(state.drawPile.length)
  })

  it('a olhada não destaca ninguém como jogador da vez', () => {
    const game = newGame(4)
    const during = publicView(game)
    expect(during.players.every((player) => !player.isActor)).toBe(true)
    // Ainda assim diz com quem o aparelho deve estar.
    expect(during.actorId).toBe(actorId(game))

    const firstId = game.players[game.firstPlayerIndex].id
    const after = publicView(finishSetup(game))
    expect(after.players.filter((player) => player.isActor).map((player) => player.id)).toEqual([
      firstId,
    ])
    expect(after.actorId).toBe(firstId)
    expect(after.look).toBeNull()
  })

  it('a visão conta como a olhada vai', () => {
    const game = newGame(4)
    const [first, second, third, last] = game.lookOrder.map((index) => game.players[index].id)
    expect(publicView(game).look).toEqual({ lookedIds: [], currentId: first, nextId: second })

    const afterFirst = passDevice(lookTwice(game))
    expect(publicView(afterFirst).look).toEqual({
      lookedIds: [first],
      currentId: second,
      nextId: third,
    })

    const afterThird = passDevice(lookTwice(passDevice(lookTwice(afterFirst))))
    expect(publicView(afterThird).look).toEqual({
      lookedIds: [first, second, third],
      currentId: last,
      nextId: null,
    })
  })

  it('na rodada seguinte, a olhada recomeça pelo jogador seguinte ao novo primeiro', () => {
    const round1 = playRound(openedRound([1, 3, 5, 7], 1000))
    const next = applyAction(round1, { type: 'next-round' }, createSeededRng(5))

    expect(next.phase).toBe('setup')
    expect(next.firstPlayerIndex).toBe(1)
    expect(next.lookOrder).toEqual([2, 3, 0, 1])
    expect(next.actorIndex).toBe(2)
    // A carta virada para o descarte também recomeça.
    expect(next.discardPile).toHaveLength(1)
    expect(next.drawPile).toHaveLength(104 - 16 - 1)
  })
})

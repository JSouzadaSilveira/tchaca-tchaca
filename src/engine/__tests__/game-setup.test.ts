import { describe, expect, it } from 'vitest'
import {
  HAND_SIZE,
  RuleError,
  START_PEEKS,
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
  it.each([2, 3, 4, 5, 6])('aceita %i jogadores', (count) => {
    const state = newGame(count)
    expect(state.players).toHaveLength(count)
    expect(state.phase).toBe('setup')
    expect(state.round).toBe(1)
  })

  it.each([0, 1, 7, 10])('rejeita %i jogadores', (count) => {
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
  /** As duas olhadas de um jogador, nas posições 2 e 3: a segunda já conclui. */
  function lookTwice(state: GameState, who: string): GameState {
    const once = applyAction(state, { type: 'setup-peek', playerId: who, slot: 2 })
    return applyAction(once, { type: 'setup-peek', playerId: who, slot: 3 })
  }

  it.each([2, 4, 5, 6])(
    '%i jogadores: a olhada não é turno e ninguém está na vez',
    (count) => {
      const state = newGame(count)
      const first = state.firstPlayerIndex
      expect(state.phase).toBe('setup')
      // Na olhada não há vez: `actorIndex` guarda quem vai abrir a rodada.
      expect(state.actorIndex).toBe(first)
      expect(state.setupPeeksLeft).toEqual(state.players.map(() => START_PEEKS))
      expect(state.setupDone).toEqual(state.players.map(() => false))
    },
  )

  it('cada jogador olha exatamente 2 cartas, sem repetir posição', () => {
    const game = newGame(4)
    const who = game.players[0].id

    let state = applyAction(game, { type: 'setup-peek', playerId: who, slot: 0 })
    expect(state.setupPeeksLeft[0]).toBe(1)
    expect(state.players[0].hand[0].knownByOwner).toBe(true)
    expect(state.players[0].hand[1].knownByOwner).toBe(false)
    expect(state.phase).toBe('setup')

    state = applyAction(state, { type: 'setup-peek', playerId: who, slot: 1 })
    expect(state.setupPeeksLeft[0]).toBe(0)
    expect(state.phase).toBe('setup')
    // Olhou as duas: concluiu, sem confirmação e sem mais jogadas.
    expect(state.setupDone[0]).toBe(true)
    expect(legalActions(state, who)).toEqual([])
    expect(
      errorCode(() => applyAction(state, { type: 'setup-peek', playerId: who, slot: 2 })),
    ).toBe('setup-already-done')
  })

  it('não dá para olhar a mesma carta duas vezes', () => {
    const game = newGame(4)
    const who = game.players[0].id
    const state = applyAction(game, { type: 'setup-peek', playerId: who, slot: 0 })
    expect(
      errorCode(() => applyAction(state, { type: 'setup-peek', playerId: who, slot: 0 })),
    ).toBe('card-already-known')
  })

  it('não aceita posição fora da mão', () => {
    const game = newGame(4)
    const who = game.players[0].id
    for (const slot of [-1, 4, 1.5]) {
      expect(errorCode(() => applyAction(game, { type: 'setup-peek', playerId: who, slot }))).toBe(
        'invalid-slot',
      )
    }
  })

  it('depois de uma olhada só, ainda não concluiu e pode olhar a outra', () => {
    const game = newGame(4)
    const who = game.players[0].id
    const state = applyAction(game, { type: 'setup-peek', playerId: who, slot: 2 })
    expect(state.setupDone[0]).toBe(false)
    expect(new Set(legalActions(state, who).map((action) => action.type))).toEqual(
      new Set(['setup-peek']),
    )
  })

  it('todos podem agir ao mesmo tempo, cada um nas próprias cartas', () => {
    const game = newGame(4)
    const [a, b] = game.players.map((player) => player.id)
    // Sem playerId, a lista junta as jogadas de todos os pendentes.
    const whoActs = new Set(
      legalActions(game).flatMap((action) => ('playerId' in action ? [action.playerId] : [])),
    )
    expect(whoActs).toEqual(new Set(game.players.map((player) => player.id)))
    // Dois jogadores diferentes agem sobre o mesmo estado, sem ordem nenhuma.
    const once = applyAction(game, { type: 'setup-peek', playerId: a, slot: 0 })
    const twice = applyAction(once, { type: 'setup-peek', playerId: b, slot: 3 })
    expect(twice.players[0].hand[0].knownByOwner).toBe(true)
    expect(twice.players[1].hand[3].knownByOwner).toBe(true)
    // Jogador desconhecido não age e não recebe jogadas.
    expect(
      errorCode(() => applyAction(game, { type: 'setup-peek', playerId: 'ninguem', slot: 0 })),
    ).toBe('unknown-player')
    expect(legalActions(game, 'ninguem')).toEqual([])
  })

  it('a rodada só começa quando todos olham, cada um com exatamente 2 cartas vistas', () => {
    const game = newGame(5)
    let state = game
    // A ordem entre os jogadores não importa mais: cada um cuida das próprias.
    const [last, ...rest] = game.players
    for (const player of rest) {
      state = lookTwice(state, player.id)
    }
    expect(state.phase).toBe('setup')
    state = lookTwice(state, last.id)
    expect(state.phase).toBe('turn')
    expect(state.actorIndex).toBe(game.firstPlayerIndex)
    expect(
      state.players.every(
        (player) => player.hand.filter((slot) => slot.knownByOwner).length === 2,
      ),
    ).toBe(true)
  })

  it('quem abre a rodada também conclui a olhada e joga em seguida', () => {
    const game = newGame(4)
    const first = game.firstPlayerIndex
    const firstId = game.players[first].id
    const others = game.players.filter((_, index) => index !== first).map((player) => player.id)

    let state = game
    for (const who of others) {
      state = lookTwice(state, who)
    }
    // Ainda falta o primeiro: a rodada não começou.
    expect(state.phase).toBe('setup')
    expect(state.setupDone[first]).toBe(false)

    state = lookTwice(state, firstId)
    expect(state.phase).toBe('turn')
    expect(state.actorIndex).toBe(first)
    expect(new Set(legalActions(state).map((action) => action.type))).toEqual(
      new Set(['flip', 'peek', 'take-discard']),
    )
    // Fora do setup, a olhada é recusada por fase, não por regra da olhada.
    expect(
      errorCode(() => applyAction(state, { type: 'setup-peek', playerId: firstId, slot: 0 })),
    ).toBe('wrong-phase')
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
    // Na olhada não há vez: nem o que vai abrir a rodada aparece.
    expect(during.actorId).toBeNull()

    const firstId = game.players[game.firstPlayerIndex].id
    const after = publicView(finishSetup(game))
    expect(after.players.filter((player) => player.isActor).map((player) => player.id)).toEqual([
      firstId,
    ])
    expect(after.actorId).toBe(firstId)
    expect(after.look).toBeNull()
  })

  it('a visão conta quem ainda não concluiu a própria olhada', () => {
    const game = newGame(4)
    const ids = game.players.map((player) => player.id)
    expect(publicView(game).look).toEqual({ pendingIds: ids })

    const [firstId, secondId] = ids
    // Olhou as duas: concluiu e sai da lista de pendentes.
    const afterOne = lookTwice(game, firstId)
    expect(publicView(afterOne).look).toEqual({ pendingIds: [secondId, ids[2], ids[3]] })
    const afterTwo = lookTwice(afterOne, secondId)
    expect(publicView(afterTwo).look).toEqual({ pendingIds: [ids[2], ids[3]] })
  })

  it('na rodada seguinte, a olhada recomeça para todos', () => {
    const round1 = playRound(openedRound([1, 3, 5, 7], 1000))
    const next = applyAction(round1, { type: 'next-round' }, createSeededRng(5))

    expect(next.phase).toBe('setup')
    expect(next.firstPlayerIndex).toBe(1)
    expect(next.actorIndex).toBe(1)
    expect(next.setupDone).toEqual(next.players.map(() => false))
    expect(next.setupPeeksLeft).toEqual(next.players.map(() => START_PEEKS))
    // A carta virada para o descarte também recomeça.
    expect(next.discardPile).toHaveLength(1)
    expect(next.drawPile).toHaveLength(104 - 16 - 1)
  })
})

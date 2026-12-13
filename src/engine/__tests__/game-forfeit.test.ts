// O pulo por tempo esgotado: operação do servidor com o relógio na mão, nunca
// uma ação de jogador — por isso não aparece em `legalActions`.
import { describe, expect, it } from 'vitest'
import {
  applyAction,
  createSeededRng,
  forfeitTurn,
  legalActions,
  publicView,
  viewFor,
} from '..'
import {
  actorId,
  callTchaca,
  checkNoLeak,
  checkTableInvariants,
  errorCode,
  gameAtFirstTurn,
  newGame,
  openedRound,
  playRound,
  topOf,
  actQuietly,
} from './helpers'

describe('pular a olhada', () => {
  it('faz as espiadas que faltam em cartas ao acaso e marca a conclusão', () => {
    const game = newGame(4)
    const who = game.players[0].id
    const state = forfeitTurn(game, who, createSeededRng(7))
    expect(state.setupPeeksLeft[0]).toBe(0)
    expect(state.setupDone[0]).toBe(true)
    // Exatamente 2 cartas dele ficaram conhecidas, em posições sorteadas.
    const known = state.players[0].hand
      .map((slot, index) => (slot.knownByOwner ? index : -1))
      .filter((index) => index !== -1)
    expect(known).toHaveLength(2)
    // Os outros continuam pendentes.
    expect(state.setupDone.slice(1)).toEqual([false, false, false])
    expect(state.phase).toBe('setup')
    // O histórico conta o pulo e as duas espiadas automáticas; os eventos
    // públicos citam posição, nunca carta.
    expect(state.log.slice(-3)).toEqual([
      { type: 'look-forfeit', playerId: who },
      { type: 'setup-peek', playerId: who, slot: known[0] },
      { type: 'setup-peek', playerId: who, slot: known[1] },
    ])
    expect(publicView(state).look).toEqual({
      pendingIds: game.players.slice(1).map((player) => player.id),
    })
    checkTableInvariants(state)
    checkNoLeak(state)
  })

  it('quem espiou uma carta antes do prazo ganha só a que falta', () => {
    const game = newGame(4)
    const who = game.players[0].id
    const peeked = applyAction(
      game,
      { type: 'setup-peek', playerId: who, slot: 3 },
      createSeededRng(1),
    )
    const state = forfeitTurn(peeked, who, createSeededRng(7))
    expect(state.setupPeeksLeft[0]).toBe(0)
    const knownSlots = state.players[0].hand.filter((slot) => slot.knownByOwner)
    expect(knownSlots).toHaveLength(2)
    // A que faltava caiu em carta que ele não tinha escolhido.
    expect(state.players[0].hand[3].knownByOwner).toBe(true)
    const forfeitAt = state.log.findIndex((entry) => entry.type === 'look-forfeit')
    const autoPeeks = state.log.slice(forfeitAt + 1).filter(
      (entry) => entry.type === 'setup-peek' && entry.playerId === who,
    )
    expect(autoPeeks).toHaveLength(1)
    checkNoLeak(state)
  })

  it('o sorteio das espiadas segue o rng dado', () => {
    const game = newGame(4)
    const who = game.players[0].id
    const withSeed = (seed: number) => forfeitTurn(game, who, createSeededRng(seed))
    const a = withSeed(3)
    const b = withSeed(3)
    const c = withSeed(4)
    const slotsOf = (state: ReturnType<typeof withSeed>) =>
      state.players[0].hand.map((slot, index) => (slot.knownByOwner ? index : -1)).filter((index) => index !== -1)
    expect(slotsOf(a)).toEqual(slotsOf(b))
    expect(slotsOf(a)).not.toEqual(slotsOf(c))
  })

  it('o último pulado começa os turnos com o primeiro jogador', () => {
    const game = newGame(3)
    const ids = game.players.map((player) => player.id)
    let state = game
    for (const who of ids.slice(0, -1)) {
      state = forfeitTurn(state, who)
    }
    expect(state.phase).toBe('setup')
    state = forfeitTurn(state, ids[ids.length - 1])
    expect(state.phase).toBe('turn')
    expect(state.actorIndex).toBe(game.firstPlayerIndex)
    checkTableInvariants(state)
    checkNoLeak(state)
  })

  it('na visão de quem foi pulado, as 2 cartas sorteadas aparecem abertas', () => {
    const game = newGame(4)
    const who = game.players[0].id
    const state = forfeitTurn(game, who, createSeededRng(11))
    const mine = viewFor(state, who).me.hand
    expect(mine.filter((slot) => slot.kind === 'known')).toHaveLength(2)
    expect(mine.filter((slot) => slot.kind === 'hidden')).toHaveLength(2)
    // E ele fica sem jogadas: a olhada dele acabou.
    expect(legalActions(state, who)).toEqual([])
    checkNoLeak(state)
  })

  it('recusa quem já concluiu a olhada', () => {
    const game = newGame(4)
    const who = game.players[0].id
    const once = forfeitTurn(game, who)
    expect(errorCode(() => forfeitTurn(once, who))).toBe('setup-already-done')
  })

  it('recusa jogador desconhecido', () => {
    const game = newGame(4)
    expect(errorCode(() => forfeitTurn(game, 'ninguem'))).toBe('unknown-player')
  })
})

describe('pular o turno', () => {
  it('no turno, passa a vez sem virar carta nem mexer nos montes', () => {
    const game = gameAtFirstTurn(4)
    const who = actorId(game)
    const state = forfeitTurn(game, who)
    expect(state.phase).toBe('turn')
    expect(state.drawPile).toHaveLength(game.drawPile.length)
    expect(state.discardPile).toHaveLength(game.discardPile.length)
    expect(state.flipped).toBeNull()
    expect(state.log.at(-1)).toEqual({ type: 'turn-forfeit', playerId: who })
    expect(state.actorIndex).toBe((game.actorIndex + 1) % game.players.length)
    checkTableInvariants(state)
    checkNoLeak(state)
  })

  it('no decide, a carta virada vai ao descarte e a vez passa direto', () => {
    const game = gameAtFirstTurn(4)
    const who = actorId(game)
    const flipped = applyAction(game, { type: 'flip', playerId: who }, createSeededRng(5))
    expect(flipped.phase).toBe('decide')
    expect(flipped.flipped).not.toBeNull()

    const state = forfeitTurn(flipped, who)
    // Direto para o turno seguinte: quem foi pulado não escolhe nada.
    expect(state.phase).toBe('turn')
    expect(topOf(state.discardPile)).toEqual(flipped.flipped)
    expect(state.flipped).toBeNull()
    expect(state.log.at(-1)).toEqual({
      type: 'turn-forfeit',
      playerId: who,
      discarded: flipped.flipped,
    })
    checkTableInvariants(state)
    checkNoLeak(state)
  })

  it('no fim do turno, passa a vez sem pedir tchaca', () => {
    const game = gameAtFirstTurn(4)
    const who = actorId(game)
    const quiet = actQuietly(game)
    expect(quiet.phase).toBe('turn-end')

    const state = forfeitTurn(quiet, who)
    expect(state.tchaca).toBeNull()
    expect(state.phase).toBe('turn')
    expect(state.actorIndex).toBe((game.actorIndex + 1) % game.players.length)
    checkTableInvariants(state)
    checkNoLeak(state)
  })

  it('recusa quem não é o jogador da vez', () => {
    const game = gameAtFirstTurn(4)
    const other = game.players[(game.actorIndex + 1) % game.players.length].id
    expect(errorCode(() => forfeitTurn(game, other))).toBe('not-your-turn')
  })

  it('recusa fora das fases de vez', () => {
    const round1 = playRound(openedRound([1, 3, 5, 7]))
    expect(round1.phase).toBe('round-over')
    expect(errorCode(() => forfeitTurn(round1, 'p1'))).toBe('wrong-phase')
  })

  it('a volta do tchaca fechada por um pulo acaba a rodada', () => {
    const opened = callTchaca(openedRound([1, 3, 5, 7]))
    const callerId = opened.tchaca?.callerId ?? ''

    // Depois de quem pediu, cada um dos outros tem um turno — e todos pulam.
    let state = opened
    for (let index = 0; index < opened.players.length - 1; index++) {
      expect(state.phase).toBe('turn')
      state = forfeitTurn(state, actorId(state))
    }
    expect(state.phase).toBe('round-over')
    expect(state.roundResult?.callerId).toBe(callerId)
    // Sem checkTableInvariants: as mãos sintéticas do openedRound não
    // satisfazem as 104 cartas únicas da mesa.
    checkNoLeak(state)
  })

  it('não modifica o estado recebido', () => {
    const setup = newGame(4)
    const beforeSetup = JSON.stringify(setup)
    forfeitTurn(setup, setup.players[0].id)
    expect(JSON.stringify(setup)).toBe(beforeSetup)

    const game = gameAtFirstTurn(4)
    const beforeTurn = JSON.stringify(game)
    forfeitTurn(game, actorId(game))
    expect(JSON.stringify(game)).toBe(beforeTurn)

    const who = actorId(game)
    const decide = applyAction(game, { type: 'flip', playerId: who }, createSeededRng(9))
    const beforeDecide = JSON.stringify(decide)
    forfeitTurn(decide, who)
    expect(JSON.stringify(decide)).toBe(beforeDecide)
  })
})

describe('a visão depois do pulo', () => {
  it('o pulado fica sem jogadas e o próximo aparece na vez', () => {
    const game = gameAtFirstTurn(4)
    const who = actorId(game)
    const state = forfeitTurn(game, who)
    expect(legalActions(state, who)).toEqual([])
    const next = actorId(state)
    expect(legalActions(state, next).length).toBeGreaterThan(0)
    expect(publicView(state).actorId).toBe(next)
  })
})

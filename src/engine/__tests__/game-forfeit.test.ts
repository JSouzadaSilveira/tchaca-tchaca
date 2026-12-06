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
  it('zera as olhadas de quem não concluiu e marca a conclusão dele', () => {
    const game = newGame(4)
    const who = game.players[0].id
    const state = forfeitTurn(game, who)
    expect(state.setupPeeksLeft[0]).toBe(0)
    expect(state.setupDone[0]).toBe(true)
    // Os outros continuam pendentes.
    expect(state.setupDone.slice(1)).toEqual([false, false, false])
    expect(state.phase).toBe('setup')
    // O evento público não cita carta nenhuma.
    expect(state.log.at(-1)).toEqual({ type: 'look-forfeit', playerId: who })
    expect(publicView(state).look).toEqual({
      pendingIds: game.players.slice(1).map((player) => player.id),
    })
    checkTableInvariants(state)
    checkNoLeak(state)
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

  it('as cartas de quem foi pulado continuam escondidas', () => {
    const game = newGame(4)
    const who = game.players[0].id
    const state = forfeitTurn(game, who)
    expect(state.players[0].hand.every((slot) => !slot.knownByOwner)).toBe(true)
    expect(viewFor(state, who).me.hand.every((slot) => slot.kind === 'hidden')).toBe(true)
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

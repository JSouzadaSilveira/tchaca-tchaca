import { describe, expect, it } from 'vitest'
import { applyAction, createSeededRng, type GameState } from '..'
import {
  finishSetup,
  gameAtFirstTurn,
  nextRoundWith,
  openedRound,
  playRound,
  scores,
} from './helpers'

describe('placar da partida', () => {
  it('a próxima rodada começa com o jogador seguinte e mãos novas', () => {
    const round1 = playRound(openedRound([1, 3, 5, 7], 1000))
    const next: GameState = applyAction(round1, { type: 'next-round' }, createSeededRng(5))

    expect(next.round).toBe(2)
    expect(next.phase).toBe('setup')
    expect(next.firstPlayerIndex).toBe(1)
    // Na olhada inicial não há vez: `actorIndex` guarda quem vai abrir a rodada.
    expect(next.actorIndex).toBe(1)
    expect(next.setupDone).toEqual(next.players.map(() => false))
    expect(scores(next)).toEqual([0, 3, 5, 7])
    // Uma carta do monte é virada para começar o descarte.
    expect(next.drawPile).toHaveLength(104 - 16 - 1)
    expect(next.discardPile).toHaveLength(1)
    expect(next.tchaca).toBeNull()
    expect(next.roundResult).toBeNull()
    for (const player of next.players) {
      expect(player.hand).toHaveLength(4)
      expect(player.hand.every((slot) => !slot.knownByOwner)).toBe(true)
    }
  })

  it('o primeiro a jogar avança uma posição a cada rodada', () => {
    let state = gameAtFirstTurn(5, 1000)
    const first = state.firstPlayerIndex
    const firsts = [state.firstPlayerIndex]

    for (let round = 2; round <= 6; round++) {
      state = playRound(state)
      expect(state.phase).toBe('round-over')
      state = finishSetup(applyAction(state, { type: 'next-round' }, createSeededRng(5)))
      expect(state.round).toBe(round)
      firsts.push(state.firstPlayerIndex)
    }

    expect(firsts).toEqual([0, 1, 2, 3, 4, 5].map((offset) => (first + offset) % 5))
  })

  it('o placar acumula até alguém atingir o limite', () => {
    const limit = 20
    let state = playRound(openedRound([0, 5, 9, 9], limit))
    expect(scores(state)).toEqual([0, 5, 9, 9])

    // Rodada 2: p2 começa e pede; p2 já tinha 5 pontos.
    state = playRound(nextRoundWith(state, [5, 0, 9, 9]))
    expect(scores(state)).toEqual([5, 5, 18, 18])
    expect(state.phase).toBe('round-over')

    // Rodada 3: p3 começa e pede; p4 chega a 27 e estoura o limite. p2 vence.
    state = playRound(nextRoundWith(state, [5, 1, 0, 9]))
    expect(state.phase).toBe('game-over')
    expect(scores(state)).toEqual([10, 6, 18, 27])
    expect(state.winnerIds).toEqual(['p2'])
  })

  it('atingir o limite encerra a partida', () => {
    const state = playRound(openedRound([0, 20, 9, 9], 20))

    expect(state.phase).toBe('game-over')
    expect(state.winnerIds).toEqual(['p1'])
  })

  it('ultrapassar o limite também encerra', () => {
    const state = playRound(openedRound([2, 25, 9, 9], 20))

    expect(state.phase).toBe('game-over')
    expect(state.winnerIds).toEqual(['p1'])
  })

  it('o limite vale para qualquer jogador, não só para quem pediu', () => {
    // p1 pede com 5 e zera; quem estoura é p3.
    const state = playRound(openedRound([5, 9, 30, 9], 20))

    expect(state.phase).toBe('game-over')
    expect(scores(state)).toEqual([0, 9, 30, 9])
    expect(state.winnerIds).toEqual(['p1'])
  })

  it('o dobro leva quem pediu ao limite, e vence outro jogador', () => {
    // p1 pede com 12, mas p2 tem 0: p1 dobra para 24 e estoura o limite de 20.
    const state = playRound(openedRound([12, 0, 9, 9], 20))

    expect(state.phase).toBe('game-over')
    expect(scores(state)).toEqual([24, 0, 9, 9])
    expect(state.winnerIds).toEqual(['p2'])
  })

  it('abaixo do limite a partida continua', () => {
    const state = playRound(openedRound([0, 5, 9, 9], 20))

    expect(state.phase).toBe('round-over')
    expect(state.winnerIds).toEqual([])
    expect(state.roundResult?.tiebreak).toBe(false)
  })
})

describe('desempate da partida', () => {
  it('empate na menor pontuação com o limite atingido gera mais uma rodada', () => {
    // p1 e p2 ficam com 0; p3 passa do limite de 10.
    const tied = playRound(openedRound([0, 0, 12, 9], 10))

    expect(tied.phase).toBe('round-over')
    expect(tied.winnerIds).toEqual([])
    expect(tied.roundResult?.tiebreak).toBe(true)
    expect(scores(tied)).toEqual([0, 0, 12, 9])

    // Todos jogam a rodada de desempate. p2 pede com 2, mas p1 tem 0: p2 dobra.
    const state = playRound(nextRoundWith(tied, [0, 2, 9, 9]))

    expect(state.phase).toBe('game-over')
    expect(scores(state)).toEqual([0, 4, 21, 18])
    expect(state.winnerIds).toEqual(['p1'])
    expect(state.roundResult?.tiebreak).toBe(false)
  })

  it('o desempate se repete enquanto houver empate', () => {
    let state = playRound(openedRound([0, 0, 12, 9], 10))

    // Rodada 2: p2 pede e empata de novo com p1.
    state = playRound(nextRoundWith(state, [0, 0, 9, 9]))
    expect(state.phase).toBe('round-over')
    expect(state.roundResult?.tiebreak).toBe(true)
    expect(scores(state)).toEqual([0, 0, 21, 18])

    // Rodada 3: p3 pede com 9, não é o menor e dobra.
    state = playRound(nextRoundWith(state, [0, 1, 9, 9]))
    expect(state.phase).toBe('game-over')
    expect(scores(state)).toEqual([0, 1, 39, 27])
    expect(state.winnerIds).toEqual(['p1'])
  })

  it('sem empate não há rodada extra', () => {
    const state = playRound(openedRound([0, 20, 9, 9], 20))

    expect(state.phase).toBe('game-over')
    expect(state.roundResult?.tiebreak).toBe(false)
  })
})

describe('histórico de rodadas', () => {
  it('cada rodada encerrada entra no histórico, sem cartas', () => {
    const state = playRound(openedRound([0, 5, 9, 9], 1000))

    expect(state.history).toHaveLength(1)
    const record = state.history[0]
    expect(record.round).toBe(1)
    // Quem está na vez quando a rodada fecha é quem pediu tchaca-tchaca.
    expect(record.callerId).toBe('p1')
    expect(record.tiebreak).toBe(false)
    expect(record.rows.map((row) => row.playerId)).toEqual(['p1', 'p2', 'p3', 'p4'])
    expect(record.rows.map((row) => row.scored)).toEqual([0, 5, 9, 9])
    expect(record.rows.every((row) => !('hand' in row))).toBe(true)
  })

  it('o histórico cresce uma linha por rodada e os totais batem com o placar', () => {
    let state = playRound(openedRound([0, 5, 9, 9], 1000))
    state = playRound(nextRoundWith(state, [5, 0, 9, 9]))

    expect(state.history).toHaveLength(2)
    expect(state.history[0].rows.map((row) => row.total)).toEqual([0, 5, 9, 9])
    // O total de cada linha da última rodada é o placar acumulado agora.
    expect(state.history[1].rows.map((row) => row.total)).toEqual(scores(state))
    expect(state.history[1].rows.map((row) => row.playerId)).toEqual(['p1', 'p2', 'p3', 'p4'])
  })

  it('o desempate fica marcado no histórico', () => {
    const state = playRound(openedRound([0, 0, 12, 9], 10))

    expect(state.history[0].tiebreak).toBe(true)
  })

  it('next-round preserva o histórico', () => {
    const round1 = playRound(openedRound([0, 5, 9, 9], 1000))
    const next: GameState = applyAction(round1, { type: 'next-round' }, createSeededRng(5))

    // O estado novo carrega o histórico, o antigo segue intacto.
    expect(next.history).toEqual(round1.history)
    expect(next.history).toHaveLength(1)
    expect(next.roundResult).toBeNull()
  })
})

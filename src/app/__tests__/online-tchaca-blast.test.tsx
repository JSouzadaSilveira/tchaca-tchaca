// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { actorId as actorIdOf } from '../../engine/__tests__/helpers'
import { applyAction, type GameState } from '../../engine'
import { TEXT } from '../../i18n/pt-BR'
import { beforeRoundEnd, knownTable } from './online-fixtures'
import {
  gameSyncFor,
  player,
  renderOnline,
  roomOf,
  serverOpen,
  serverPush,
  type FakeSocket,
} from './online-fixtures'

const ROOM = 'ABCD'
const TOKEN = 'token-1'

afterEach(() => {
  // O efeito alterna classe no body: não pode vazar para o teste seguinte.
  document.body.classList.remove('blast-shake')
  vi.useRealTimers()
})

/** Sala e credenciais para `state`, entrando no lugar de `seatId` (pode não ser a vez). */
function enterGame(sockets: FakeSocket[], state: GameState, seatId: string): void {
  const room = roomOf(
    ROOM,
    state.players.map((p) => player(p.id, p.name)),
  )
  serverPush(sockets[0], { type: 'joined', playerId: seatId, token: TOKEN, room })
  serverPush(sockets[0], { type: 'sync', room, game: gameSyncFor(state, seatId) })
}

/** Empurra um novo sync com o estado dado. */
function push(sockets: FakeSocket[], state: GameState, seatId: string): void {
  serverPush(sockets[0], {
    type: 'sync',
    room: roomOf(ROOM, state.players.map((p) => player(p.id, p.name))),
    game: gameSyncFor(state, seatId),
  })
}

/**
 * O mesmo estado com um tchaca-tchaca novo: o campo `tchaca` do estado é o
 * gatilho do efeito; o evento vai no log para o histórico da mesa acompanhar.
 */
function withTchaca(state: GameState, callerId: string): GameState {
  return {
    ...state,
    tchaca: { callerId },
    log: [...state.log, { type: 'tchaca', playerId: callerId }],
  }
}

/**
 * O chip com o nome de quem pediu fica dentro do efeito; a mesma frase existe
 * no histórico da mesa, então a busca sai do escopo do overlay.
 */
function blastScope(): HTMLElement {
  const alert = screen.getByRole('alert')
  if (!(alert.parentElement instanceof HTMLElement)) throw new Error('efeito sem escopo')
  return alert.parentElement
}

describe('explosão do tchaca-tchaca', () => {
  it('tchaca alheio dispara o efeito na tela com o nome de quem pediu', () => {
    const state = knownTable()
    const { sockets } = renderOnline()
    serverOpen(sockets[0])
    // Este cliente é o p2; quem pede é o p1.
    enterGame(sockets, state, 'p2')
    expect(screen.queryByRole('alert')).toBeNull()
    // O som pré-carrega junto com o vídeo, antes de qualquer tchaca.
    expect(document.querySelector('audio')).not.toBeNull()

    push(sockets, withTchaca(state, 'p1'), 'p2')

    expect(screen.getByRole('alert')).toHaveTextContent(TEXT.blast.shout)
    expect(within(blastScope()).getByText(TEXT.blast.by('Jogador 1'))).toBeInTheDocument()
    expect(document.body.classList.contains('blast-shake')).toBe(true)
  })

  it('a explosão toca o estrondo junto com o vídeo', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)

    try {
      const state = knownTable()
      const { sockets } = renderOnline()
      serverOpen(sockets[0])
      enterGame(sockets, state, 'p2')

      push(sockets, withTchaca(state, 'p1'), 'p2')

      const audio = document.querySelector('audio')
      expect(audio).not.toBeNull()
      expect(playSpy.mock.instances).toContain(audio)
      expect(playSpy).toHaveBeenCalled()
    } finally {
      playSpy.mockRestore()
    }
  })

  it('tchaca próprio não dispara; na rodada seguinte, o alheio dispara', () => {
    const state = knownTable()
    const { sockets } = renderOnline()
    serverOpen(sockets[0])
    enterGame(sockets, state, 'p1')

    // O próprio p1 pede: nada na tela dele.
    push(sockets, withTchaca(state, 'p1'), 'p1')
    expect(screen.queryByRole('alert')).toBeNull()

    // A rodada acaba e o estado volta a tchaca nulo.
    push(sockets, state, 'p1')

    // Na rodada seguinte o p2 pede: agora o efeito sai.
    push(sockets, withTchaca(state, 'p2'), 'p1')
    expect(within(blastScope()).getByText(TEXT.blast.by('Jogador 2'))).toBeInTheDocument()
  })

  it('reconexão com tchaca em andamento não repete o efeito; um novo chamado dispara', () => {
    // O p1 pediu tchaca antes da queda deste cliente; ao voltar, o estado já traz.
    const state = beforeRoundEnd()
    const { sockets } = renderOnline()
    serverOpen(sockets[0])
    enterGame(sockets, state, 'p2')
    expect(screen.queryByRole('alert')).toBeNull()

    // A rodada acaba de verdade (o quarto passa a vez) e o tchaca zera.
    push(
      sockets,
      applyAction(state, { type: 'end-turn', playerId: actorIdOf(state) }),
      'p2',
    )
    expect(screen.queryByRole('alert')).toBeNull()

    // Rodada nova, tchaca novo: dispara.
    push(sockets, withTchaca(knownTable(), 'p3'), 'p2')
    expect(within(blastScope()).getByText(TEXT.blast.by('Jogador 3'))).toBeInTheDocument()
  })

  it('o efeito sai sozinho depois de 2,5s', () => {
    vi.useFakeTimers()
    const state = knownTable()
    const { sockets } = renderOnline()
    serverOpen(sockets[0])
    enterGame(sockets, state, 'p2')

    push(sockets, withTchaca(state, 'p1'), 'p2')
    expect(screen.getByRole('alert')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(2_600)
    })
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.body.classList.contains('blast-shake')).toBe(false)
  })

  it('tchaca alheio dispara mesmo com este cliente na vez', () => {
    // O disparo olha o callerId do estado, não quem está na vez.
    const state = knownTable() // a vez é do p1
    const { sockets } = renderOnline()
    serverOpen(sockets[0])
    enterGame(sockets, state, actorIdOf(state)) // p1 na vez E no lugar

    push(sockets, withTchaca(state, 'p2'), 'p1')
    expect(screen.getByRole('alert')).toBeInTheDocument()
  })

  it('com a explosão desligada nas configurações, nada aparece nem pré-carrega', () => {
    localStorage.setItem('tchaca-settings:v1', JSON.stringify({ blastAnimation: false }))
    const state = knownTable()
    const { sockets } = renderOnline()
    serverOpen(sockets[0])
    enterGame(sockets, state, 'p2')
    expect(document.querySelector('video')).toBeNull()

    push(sockets, withTchaca(state, 'p1'), 'p2')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.querySelector('video')).toBeNull()
    expect(document.querySelector('audio')).toBeNull()
  })
})

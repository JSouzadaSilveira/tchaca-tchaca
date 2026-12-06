// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TEXT } from '../../i18n/pt-BR'
import { player, renderOnline, roomOf, serverClose, serverOpen, serverPush } from './online-fixtures'

// O jitter da reconexão usa Math.random: com o teto de 250ms, adiantar 2s
// cobre qualquer sorteio do primeiro backoff de 1s.
beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('reconexão online', () => {
  it('cai, volta sozinho e reentra com a sessão salva', () => {
    const { sockets } = renderOnline()

    serverOpen(sockets[0])
    serverPush(sockets[0], {
      type: 'joined',
      playerId: 'p1',
      token: 'token-1',
      room: roomOf('ABCD', [player('p1', 'Ana')]),
    })
    expect(sockets).toHaveLength(1)

    serverClose(sockets[0])
    expect(screen.getByText(TEXT.online.status.reconnecting)).toBeInTheDocument()
    // A sala não é esquecida na queda: a tela mostra o último estado conhecido.
    expect(screen.getByText('ABCD')).toBeInTheDocument()

    // O backoff de 1s abre um socket novo.
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(sockets).toHaveLength(2)

    serverOpen(sockets[1])
    expect(sockets[1].sentPayloads()).toEqual([
      { type: 'rejoin', code: 'ABCD', playerId: 'p1', token: 'token-1' },
    ])

    // O servidor confirma: a sala segue de onde parou.
    serverPush(sockets[1], {
      type: 'joined',
      playerId: 'p1',
      token: 'token-2',
      room: roomOf('ABCD', [player('p1', 'Ana')]),
    })
    expect(screen.getByText('ABCD')).toBeInTheDocument()
    expect(screen.queryByText(TEXT.online.status.reconnecting)).toBeNull()
  })

  it('token recusado encerra a sessão: de volta ao lobby e sem credenciais', () => {
    const { sockets } = renderOnline()

    serverOpen(sockets[0])
    serverPush(sockets[0], {
      type: 'joined',
      playerId: 'p1',
      token: 'token-1',
      room: roomOf('ABCD', [player('p1', 'Ana')]),
    })
    serverClose(sockets[0])
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    serverOpen(sockets[1])

    serverPush(sockets[1], { type: 'error', code: 'bad-token' })

    expect(screen.getByText(TEXT.online.errors['bad-token'])).toBeInTheDocument()
    // O lobby volta do zero: sem credenciais guardadas e sem sala na tela.
    expect(screen.getByRole('button', { name: TEXT.online.lobby.create })).toBeInTheDocument()
    expect(screen.getByLabelText(TEXT.online.lobby.name)).toHaveValue('')
    expect(localStorage.getItem('tchaca-online:v1')).toBeNull()
  })
})

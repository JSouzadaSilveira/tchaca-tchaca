// Apoio dos testes online: um socket falso com fila e a montagem do modo inteiro.
//
// O provider aceita injetar a factory do socket; aqui ela devolve instâncias
// de FakeSocket, que guarda o que o cliente mandou e deixa o teste empurrar
// mensagens do servidor na ordem que quiser.
import { act, cleanup, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach } from 'vitest'
import { StrictMode } from 'react'
import type { Card, GameState, Rank, Suit } from '../../engine'
import { publicView, viewFor } from '../../engine'
import {
  actQuietly,
  callTchaca,
  card,
  gameAtFirstTurn,
  openedRound,
  setHands,
  skipTurn,
} from '../../engine/__tests__/helpers'
import type {
  ClientMessage,
  GameSync,
  RoomPlayerView,
  RoomView,
  ServerMessage,
} from '../../protocol/messages'
import { OnlineProvider } from '../online/OnlineProvider'
import { OnlineShell } from '../online/OnlineShell'
import { SettingsProvider } from '../settings/context'

// O Vitest roda sem globais: sem isto, a tela de um teste atrapalha o seguinte.
afterEach(() => {
  cleanup()
  localStorage.clear()
})

const RANK_CYCLE: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const SUIT_CYCLE: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs']

/** Pontos de cada jogador na rodada usada para chegar ao fim de um turno. */
const LOW_HANDS = [1, 3, 5, 7]

/**
 * Mesa em que cada jogador tem 4 cartas de cara diferente das outras e já viu
 * as posições 0 e 1. O limite é alto para a partida nunca acabar no teste.
 * A carta virada no início não se repete nas mãos, para os testes poderem
 * procurar cartas pelo nome.
 */
export function knownTable(): GameState {
  const base = gameAtFirstTurn(4, 1000)
  let next = 0
  const draw = (): Card => {
    const index = next++
    return card(RANK_CYCLE[index % 13], SUIT_CYCLE[index % 4], Math.floor(index / 13) % 2)
  }
  const table = setHands(base, base.players.map(() => ({ cards: [draw(), draw(), draw(), draw()] })))
  return { ...table, discardPile: [card('K', 'hearts', 1)] }
}

/**
 * Rodada em que p1 pediu tchaca-tchaca, o segundo e o terceiro jogaram e o
 * quarto já agiu. Falta só o quarto passar a vez para a rodada acabar.
 */
export function beforeRoundEnd(): GameState {
  return actQuietly(skipTurn(skipTurn(callTchaca(openedRound(LOW_HANDS)))))
}

/** Todas as cartas desenhadas na tela. */
export function facesOnScreen(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-card-id]'))
}

/** Ids das cartas desenhadas na mão de quem está na vez (sem as cartas públicas da mesa). */
export function handFaceIds(): (string | undefined)[] {
  const hand = document.querySelector('[role="group"][aria-label="Sua mão"]')
  if (!hand) return []
  return Array.from(hand.querySelectorAll<HTMLElement>('[data-card-id]')).map(
    (face) => face.dataset.cardId,
  )
}

export class FakeSocket {
  private sent: string[] = []
  onopen: ((event: Event) => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null

  send(data: string): void {
    this.sent.push(data)
  }

  // Fechamento local (desmontagem): não dispara handler — o provider já ignora
  // onclose quando é ele mesmo quem fechou.
  close(): void {}

  /** O servidor aceitou a conexão. */
  serverOpen(): void {
    this.onopen?.(new Event('open'))
  }

  /** O servidor manda uma mensagem. */
  serverPush(message: ServerMessage): void {
    this.onmessage?.(new MessageEvent('message', { data: JSON.stringify(message) }))
  }

  /** O servidor fechou a conexão: ao cliente cabe reconectar sozinho. */
  serverClose(): void {
    this.onclose?.(new CloseEvent('close'))
  }

  /** O que o cliente mandou, de volta a objetos. */
  sentPayloads(): ClientMessage[] {
    return this.sent.map((data) => JSON.parse(data) as ClientMessage)
  }
}

export function player(id: string, name: string, connected = true, ready = false): RoomPlayerView {
  return { id, name, connected, ready }
}

export function roomOf(code: string, players: RoomPlayerView[]): RoomView {
  return { code, hostId: players[0]?.id ?? '', scoreLimit: 50, turnSeconds: 30, players }
}

/** O par público/privado que o servidor manda para `playerId` numa partida real. */
export function gameSyncFor(
  state: GameState,
  playerId: string,
  turnDeadline: GameSync['turnDeadline'] = null,
): GameSync {
  return { table: publicView(state), view: viewFor(state, playerId), turnDeadline }
}

/** Um prazo de turno do jeito que o servidor manda, para facilitar nos testes. */
export function deadlineFor(playerId: string, secondsLeft = 30): NonNullable<GameSync['turnDeadline']> {
  const serverNow = 1_000_000
  return { playerId, endsAt: serverNow + secondsLeft * 1000, serverNow }
}

interface RenderOnlineOptions {
  /** Monta dentro do StrictMode, como no dev: o efeito da conexão roda duas vezes. */
  strict?: boolean
}

interface RenderOnlineResult {
  user: ReturnType<typeof userEvent.setup>
  /** Um socket por tentativa de conexão, na ordem em que foram abertos. */
  sockets: FakeSocket[]
  lastSocket: () => FakeSocket
}

/** Monta o modo online inteiro sobre um socket falso. */
export function renderOnline({ strict = false }: RenderOnlineOptions = {}): RenderOnlineResult {
  const sockets: FakeSocket[] = []
  const tree = (
    <SettingsProvider>
      <OnlineProvider
        createSocket={() => {
          const socket = new FakeSocket()
          sockets.push(socket)
          return socket
        }}
      >
        <OnlineShell />
      </OnlineProvider>
    </SettingsProvider>
  )
  render(strict ? <StrictMode>{tree}</StrictMode> : tree)
  return {
    user: userEvent.setup(),
    sockets,
    lastSocket: () => {
      const socket = sockets[sockets.length - 1]
      if (!socket) throw new Error('Nenhum socket foi aberto.')
      return socket
    },
  }
}

// Os handlers do provider chamam setState, então os eventos falsos passam por act.
export function serverOpen(socket: FakeSocket): void {
  act(() => socket.serverOpen())
}

export function serverPush(socket: FakeSocket, message: ServerMessage): void {
  act(() => socket.serverPush(message))
}

export function serverClose(socket: FakeSocket): void {
  act(() => socket.serverClose())
}

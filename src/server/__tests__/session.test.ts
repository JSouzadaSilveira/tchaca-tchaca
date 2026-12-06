// Testes da sessão: janela deslizante do rate limit e a adaptação do socket
// (envio ignorado fora do OPEN, close repassado ao store). Sem rede: um
// socket de mentira com a mesma superfície que o ws expõe à sessão.
import { describe, expect, it } from 'vitest'
import type { RawData } from 'ws'
import { createRoomStore } from '../rooms'
import { attachSession, createRateLimiter } from '../session'

/** WebSocket de mentira com a superfície que attachSession usa. */
function fakeSocket(open = true) {
  const listeners = new Map<string, ((...args: unknown[]) => void) | undefined>()
  const sent: string[] = []
  const closes: { code?: number; data?: string | Buffer }[] = []
  const socket = {
    get readyState() {
      return open ? 1 : 3
    },
    send(payload: string) {
      sent.push(payload)
    },
    close(code?: number, data?: string | Buffer) {
      closes.push({ code, data })
    },
    on(event: string, listener: (...args: unknown[]) => void) {
      listeners.set(event, listener)
    },
    emit(event: string, ...args: unknown[]) {
      listeners.get(event)?.(...args)
    },
    sent,
    closes,
  }
  return { socket, emitMessage: (raw: RawData) => socket.emit('message', raw, false), close: () => socket.emit('close') }
}

const rawText = (message: object) => Buffer.from(JSON.stringify(message), 'utf8')

describe('createRateLimiter', () => {
  it('deixa 20 mensagens na janela e recusa a 21ª', () => {
    let clock = 0
    const limiter = createRateLimiter({ now: () => clock })
    for (let index = 0; index < 20; index++) expect(limiter.allow()).toBe(true)
    expect(limiter.allow()).toBe(false)
    // Janela deslizante: meio caminho não libera o limite inteiro.
    clock += 500
    expect(limiter.allow()).toBe(false)
    clock += 501
    expect(limiter.allow()).toBe(true)
  })

  it('reset esquece o histórico da conexão', () => {
    const limiter = createRateLimiter({ now: () => 0 })
    for (let index = 0; index < 20; index++) limiter.allow()
    expect(limiter.allow()).toBe(false)
    limiter.reset()
    expect(limiter.allow()).toBe(true)
  })
})

describe('attachSession', () => {
  it('rajada de 30 mensagens: 20 viram erro e 10 são silêncio', () => {
    const store = createRoomStore()
    const session = fakeSocket()
    attachSession(store, session.socket)
    for (let index = 0; index < 30; index++) {
      session.emitMessage(Buffer.from('não é json', 'utf8'))
    }
    expect(session.socket.sent).toHaveLength(20)
    for (const payload of session.socket.sent) {
      expect(JSON.parse(payload)).toEqual({ type: 'error', code: 'invalid-message' })
    }
  })

  it('a sessão repassa o close ao store: os outros vêem connected false', () => {
    const store = createRoomStore()
    const hostSession = fakeSocket()
    attachSession(store, hostSession.socket)
    hostSession.emitMessage(rawText({ type: 'create', name: 'Ana' }))
    const joined = JSON.parse(hostSession.socket.sent[0]) as { room: { code: string } }
    const code = joined.room.code

    const guestSession = fakeSocket()
    attachSession(store, guestSession.socket)
    guestSession.emitMessage(rawText({ type: 'join', code, name: 'Bia' }))

    guestSession.close()

    // O host recebeu o sync da queda, com o lugar marcado como desconectado.
    const last = JSON.parse(hostSession.socket.sent.at(-1) ?? '{}') as {
      type: string
      room?: { players?: { name: string; connected: boolean }[] }
    }
    expect(last.type).toBe('sync')
    const bia = last.room?.players?.find((player) => player.name === 'Bia')
    expect(bia?.connected).toBe(false)
  })

  it('não envia nada para um socket fora do OPEN, mas o store ainda escuta', () => {
    const store = createRoomStore()
    const session = fakeSocket(false)
    attachSession(store, session.socket)
    session.emitMessage(rawText({ type: 'create', name: 'Ana' }))
    // A sessão foi processada (a sala existe), mas a resposta se perde.
    expect(session.socket.sent).toHaveLength(0)
    expect(store.rooms()).toHaveLength(1)
  })

  it('fragmentos e ArrayBuffer chegam como texto, não só Buffer', () => {
    const store = createRoomStore()
    const session = fakeSocket()
    attachSession(store, session.socket)
    const text = JSON.stringify({ type: 'create', name: 'Ana' })
    session.emitMessage([Buffer.from(text.slice(0, 10), 'utf8'), Buffer.from(text.slice(10), 'utf8')])
    expect(store.rooms()).toHaveLength(1)
    expect(session.socket.sent).toHaveLength(2)

    // Outra conexão (a primeira já tem lugar) manda o mesmo JSON num
    // ArrayBuffer exato, como o ws entrega frames não-binários.
    const second = fakeSocket()
    attachSession(store, second.socket)
    second.emitMessage(new TextEncoder().encode(text).buffer)
    expect(store.rooms()).toHaveLength(2)
    expect(second.socket.sent).toHaveLength(2)
  })
})

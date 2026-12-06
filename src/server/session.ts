// Cola entre `ws` e o store de salas: adapta o WebSocket à PlayerConnection e
// aplica o limite de mensagens por conexão — assunto de sessão, não de sala.
import { WebSocket } from 'ws'
import type { RawData } from 'ws'
import type { PlayerConnection, RoomStore } from './rooms'

export interface RateLimiter {
  allow(): boolean
  /** Esquece o histórico da conexão; chamado no close. */
  reset(): void
}

export interface RateLimiterOptions {
  /** Mensagens permitidas por janela (padrão: 20). */
  limit?: number
  /** Tamanho da janela deslizante, em ms (padrão: 1000). */
  windowMs?: number
  /** Relógio injetável, para os testes não dormirem. */
  now?: () => number
}

/** Janela deslizante simples: guarda os instantes das últimas mensagens. */
export function createRateLimiter(options: RateLimiterOptions = {}): RateLimiter {
  const limit = options.limit ?? 20
  const windowMs = options.windowMs ?? 1000
  const now = options.now ?? (() => Date.now())
  let hits: number[] = []
  return {
    allow() {
      const instant = now()
      hits = hits.filter((hit) => instant - hit < windowMs)
      if (hits.length >= limit) return false
      hits.push(instant)
      return true
    },
    reset() {
      hits = []
    },
  }
}

/** O recorte do WebSocket que a sessão usa; os testes passam um objeto falso. */
interface SocketLike {
  readonly readyState: number
  send(payload: string): void
  close(code?: number, data?: string | Buffer): void
  /** Assinatura larga de propósito: cobre o `on` sobrecarregado do ws. */
  on(event: string, listener: (...args: unknown[]) => void): unknown
}

/** O ws entrega Buffer, fragmentos ou ArrayBuffer; o store quer texto UTF-8. */
function rawToText(raw: RawData): string {
  if (Array.isArray(raw)) return Buffer.concat(raw).toString('utf8')
  if (raw instanceof ArrayBuffer) return Buffer.from(raw).toString('utf8')
  return raw.toString('utf8')
}

/** Adapta o socket à interface mínima do store, sem envio fora do estado OPEN. */
function asConnection(socket: SocketLike): PlayerConnection {
  return {
    send(payload) {
      if (socket.readyState !== WebSocket.OPEN) return
      socket.send(payload)
    },
    close(code, reason) {
      socket.close(code, reason)
    },
  }
}

/**
 * Registra a sessão de um socket no store e devolve a conexão adaptada.
 * Mensagens acima do limite são descartadas silenciosamente — sem resposta,
 * sem erro: rajada não deve ganhar eco.
 */
export function attachSession(
  store: RoomStore,
  socket: SocketLike,
  limiter: RateLimiter = createRateLimiter(),
): PlayerConnection {
  const conn = asConnection(socket)
  socket.on('message', (...args: unknown[]) => {
    // Excedente da rajada: ignorado silenciosamente, sem resposta nem erro.
    if (!limiter.allow()) return
    store.handleMessage(conn, rawToText(args[0] as RawData))
  })
  socket.on('close', () => {
    // A janela morre com a conexão: sem entrada órfã no limiter.
    limiter.reset()
    store.handleDisconnect(conn)
  })
  return conn
}

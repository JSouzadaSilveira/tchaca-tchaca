// Integração com soquetes reais: startServer numa porta efêmera, quatro
// clientes do pacote ws, create + join + start + uma jogada, e o sync chegando
// em todos — uma mesa cheia de verdade, com o relógio da partida já correndo.
import { describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import type { ClientMessage, ServerMessage } from '../../protocol/messages'
import { startServer } from '../main'

interface ClientHandle {
  send(message: ClientMessage): void
  next(timeoutMs?: number): Promise<ServerMessage>
  /** Esvazia a fila de mensagens que chegaram sem ninguém esperando. */
  drain(): Promise<ServerMessage[]>
  close(): Promise<void>
}

/** Cliente ws real com fila de mensagens e espera por conflito resolvida. */
function openClient(url: string): Promise<ClientHandle> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url)
    const queue: ServerMessage[] = []
    const waiters: ((message: ServerMessage) => void)[] = []
    ws.on('message', (raw) => {
      const message = JSON.parse(String(raw)) as ServerMessage
      const waiter = waiters.shift()
      if (waiter) waiter(message)
      else queue.push(message)
    })
    ws.on('open', () => {
      const next = (timeoutMs = 3000): Promise<ServerMessage> =>
        new Promise<ServerMessage>((res, rej) => {
          const queued = queue.shift()
          if (queued) {
            res(queued)
            return
          }
          const onMessage = (message: ServerMessage) => {
            clearTimeout(timer)
            res(message)
          }
          // No estouro, o ouvinte sai da fila: um ouvinte velho ficaria
          // comendo as mensagens das próximas esperas.
          const timer = setTimeout(() => {
            const index = waiters.indexOf(onMessage)
            if (index !== -1) waiters.splice(index, 1)
            rej(new Error('mensagem não chegou a tempo'))
          }, timeoutMs)
          waiters.push(onMessage)
        })
      resolve({
        send: (message) => ws.send(JSON.stringify(message)),
        next,
        drain: async () => {
          const rest: ServerMessage[] = []
          for (;;) {
            try {
              rest.push(await next(120))
            } catch {
              return rest
            }
          }
        },
        close: () =>
          new Promise<void>((res) => {
            ws.on('close', () => res())
            ws.close()
          }),
      })
    })
    ws.on('error', reject)
  })
}

describe('integração com soquetes reais', () => {
  it('quatro clientes abrem sala, começam a partida e fazem uma olhada', async () => {
    const server = await startServer({ port: 0 })
    try {
      const base = `127.0.0.1:${server.port}`
      const health = await fetch(`http://${base}/healthz`)
      expect(health.status).toBe(200)

      const clients = [await openClient(`ws://${base}`)]
      clients[0].send({ type: 'create', name: 'Ana' })
      const joined = await clients[0].next()
      if (joined.type !== 'joined') throw new Error('o create não devolveu joined')
      expect(joined.room.code).toHaveLength(4)
      expect((await clients[0].next()).type).toBe('sync')

      for (const name of ['Bia', 'Ciro', 'Duda']) {
        const client = await openClient(`ws://${base}`)
        clients.push(client)
        client.send({ type: 'join', code: joined.room.code, name })
        expect((await client.next()).type).toBe('joined')
        expect((await client.next()).type).toBe('sync')
        // O host vê a entrada de cada um.
        const update = await clients[0].next()
        if (update.type !== 'sync') throw new Error('o host não viu o join')
        expect(update.room.players.some((player) => player.name === name)).toBe(true)
      }

      // Cada convidado ainda tem na fila os syncs do lobby sobre as entradas
      // dos outros; sem esvaziar, o próximo next() devolveria um sync velho.
      await Promise.all(clients.map((client) => client.drain()))

      clients[0].send({ type: 'start' })
      const started = await Promise.all(clients.map((client) => client.next()))
      for (const sync of started) {
        expect(sync.type).toBe('sync')
        if (sync.type !== 'sync' || !sync.game) throw new Error('sync sem partida')
        expect(sync.game.table.phase).toBe('setup')
      }

      // Na olhada inicial todos estão pendentes ao mesmo tempo; qualquer um
      // manda a primeira jogada da partida real.
      const first = started[0]
      if (first.type !== 'sync' || !first.game) throw new Error('sem partida no host')
      expect(first.game.table.look?.pendingIds).toHaveLength(4)
      // O playerId vindo do cliente é ignorado: o servidor usa o do lugar.
      clients[0].send({ type: 'action', action: { type: 'setup-peek', playerId: 'falso', slot: 0 } })

      const afterPeek = await Promise.all(clients.map((client) => client.next()))
      for (let index = 0; index < clients.length; index++) {
        const sync = afterPeek[index]
        if (sync.type !== 'sync' || !sync.game) throw new Error('sync sem partida')
        // A olhada é privada: o contador cai só na visão de quem a fez.
        expect(sync.game.view.me.setupPeeksLeft).toBe(index === 0 ? 1 : 2)
        // E o prazo da própria olhada chegou no fio.
        expect(sync.game.turnDeadline?.playerId).toBe(sync.game.view.me.id)
      }

      await Promise.all(clients.map((client) => client.close()))
    } finally {
      await server.close()
    }
  })
})

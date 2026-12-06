// Processo do servidor: HTTP com os arquivos do cliente e WebSocket do jogo.
// Magro de propósito — toda regra de sala mora em rooms.ts, para os testes
// não precisarem de rede nem de processo.
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { pathToFileURL } from 'node:url'
import sirv from 'sirv'
import { WebSocketServer } from 'ws'
import type { WebSocket } from 'ws'
import { createRoomStore } from './rooms'
import { attachSession } from './session'

/** Teto de conexões simultâneas: além disso, 1013 manda o cliente voltar depois. */
const MAX_CONNECTIONS = 300
const SERVER_FULL_CODE = 1013
const HEARTBEAT_MS = 30_000
/** Um frame WebSocket vazio cabe de sobra neste jogo; mais que isso é abuso. */
const MAX_PAYLOAD_BYTES = 4 * 1024
/**
 * Relógio da partida (pulos por prazo expirado e GC de salas). 1 s de
 * granularidade: um pulo pode atrasar até um segundo além do prazo, o que não
 * se nota num turno de dezenas de segundos.
 */
const TICK_MS = 1_000

export interface RunningServer {
  /** Porta real, útil quando o teste pede `port: 0`. */
  port: number
  /** Fecha os WebSockets e o HTTP e limpa o heartbeat. */
  close(): Promise<void>
}

export async function startServer(options: { port?: number } = {}): Promise<RunningServer> {
  const store = createRoomStore()
  // Em dev não há build do cliente: servir dist/ só quando ele existe.
  const serveStatic = existsSync('dist') ? sirv('dist', { single: true }) : null

  const http = createServer((request, response) => {
    const path = request.url?.split('?')[0] ?? ''
    if (path === '/healthz') {
      response.writeHead(200, { 'content-type': 'text/plain' })
      response.end('ok')
      return
    }
    if (!serveStatic) {
      response.writeHead(404, { 'content-type': 'text/plain' })
      response.end('sem build do cliente; rode `npm run build`')
      return
    }
    serveStatic(request, response, () => {
      response.writeHead(404, { 'content-type': 'text/plain' })
      response.end('não encontrado')
    })
  })

  const wss = new WebSocketServer({ server: http, maxPayload: MAX_PAYLOAD_BYTES })

  /** Respondeu ao ping desde a última varredura do heartbeat. */
  const alive = new WeakSet<WebSocket>()
  let connections = 0

  wss.on('connection', (socket) => {
    if (connections >= MAX_CONNECTIONS) {
      socket.close(SERVER_FULL_CODE, 'servidor cheio')
      return
    }
    connections += 1
    alive.add(socket)
    attachSession(store, socket)
    socket.on('pong', () => alive.add(socket))
    socket.on('close', () => {
      connections -= 1
    })
  })

  // Heartbeat clássico do ws: quem não respondeu ao último ping morre. O
  // interval fica unref'd para nunca segurar o processo aberto sozinho.
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!alive.has(socket)) {
        socket.terminate()
        continue
      }
      alive.delete(socket)
      socket.ping()
    }
  }, HEARTBEAT_MS)
  heartbeat.unref()

  // O mesmo interval cuida do GC de salas (sweep) e do relógio de turno
  // (checkDeadlines) — o store nunca agenda a si mesmo, quem agenda é o
  // processo. Aqui finalmente o sweep passa a rodar fora dos testes.
  const ticker = setInterval(() => {
    store.sweep()
    store.checkDeadlines()
  }, TICK_MS)
  ticker.unref()

  const envPort = Number(process.env.PORT)
  const port = options.port ?? (Number.isInteger(envPort) && envPort > 0 ? envPort : 8787)
  await new Promise<void>((resolve, reject) => {
    http.once('error', reject)
    http.listen(port, () => resolve())
  })

  return {
    port: (http.address() as AddressInfo).port,
    close() {
      clearInterval(heartbeat)
      clearInterval(ticker)
      // O wss com servidor HTTP externo não encerra os clientes no close():
      // só espera eles caírem sozinhos, e o callback nunca viria. Desligamento
      // é corte de linha na hora, sem aperto de mão de fechamento.
      for (const socket of wss.clients) socket.terminate()
      return new Promise<void>((resolve, reject) => {
        wss.close(() => {
          http.closeIdleConnections()
          http.close((error) => (error ? reject(error) : resolve()))
        })
      })
    },
  }
}

// Sobe o processo só quando executado diretamente: `tsx watch src/server/main.ts`
// no dev ou o bundle dist-server/main.js no prod. Importado pelos testes, não
// sobe nada — por isso o guard em vez de um arquivo bin separado.
const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : ''
if (import.meta.url === entry) {
  startServer().then((server) => {
    console.log(`tchaca-tchaca: servidor na porta ${server.port}`)
  })
}

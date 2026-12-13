// Salas e sessões do servidor autoritativo. Toda a lógica vive aqui e nada
// importa `ws`: as conexões são abstraídas em PlayerConnection para que os
// testes dirijam o servidor com soquetes falsos, sem rede. O processo real
// entra por session.ts, que adapta o WebSocket a esta interface.
import { randomBytes } from 'node:crypto'
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  applyAction,
  createGame,
  forfeitTurn,
  publicView,
  viewFor,
  type Action,
  type GameState,
  type Rng,
} from '../engine'
import { isClientMessage } from '../protocol/guards'
import type {
  ClientMessage,
  ErrorCode,
  GameSync,
  RoomView,
  ServerMessage,
  TurnDeadline,
} from '../protocol/messages'

/** O que o servidor precisa de uma conexão. Quem adapta o `ws` é session.ts. */
export interface PlayerConnection {
  /** Envia JSON serializado; implementações reais passam por WebSocket.send. */
  send(payload: string): void
  close(code?: number, reason?: string): void
}

/** Lugar fixo na sala. O token é a identidade que prova quem reconecta. */
export interface Seat {
  playerId: string
  name: string
  token: string
  connected: boolean
  conn: PlayerConnection | null
}

/**
 * Prazo corrente da vez, em relógio do servidor. A chave muda só quando muda
 * quem precisa agir: as subfases do mesmo turno (turn → decide → turn-end)
 * compartilham o mesmo instante, e a olhada inicial toda compartilha o do
 * começo da rodada.
 */
interface RoomDeadline {
  key: string
  /** Quem precisa agir; null na olhada inicial, onde valem todos os pendentes. */
  playerId: string | null
  endsAt: number
}

/** Sala: lugares fixos e, quando aberta, a partida em curso. */
export interface Room {
  code: string
  hostId: string
  scoreLimit: number
  /** Tempo por turno em segundos; 0 é sem limite. */
  turnSeconds: number
  seats: Seat[]
  game: GameState | null
  /** Prazo corrente; null quando sem limite, sem partida ou em fase pública. */
  deadline: RoomDeadline | null
  /** Última vez que alguma conexão esteve na sala. */
  lastConnectedAt: number
  /** Instante em que a sala ficou sem nenhuma conexão; null enquanto há alguém. */
  emptySince: number | null
}

export interface RoomStoreOptions {
  /** Fonte de aleatoriedade do motor e dos códigos/tokens; injetável para testes. */
  rng?: Rng
  /** Limite de pontos quando o create não traz um válido (padrão: 50). */
  scoreLimitDefault?: number
  /** Tempo por turno quando o create não traz um válido (padrão: 30). */
  turnSecondsDefault?: number
  /** Relógio, para o sweep poder ser testado sem esperar minutos. */
  now?: () => number
}

export interface RoomStore {
  /** Ponto único de entrada de toda mensagem de cliente já validada como texto. */
  handleMessage(conn: PlayerConnection, raw: string): void
  handleDisconnect(conn: PlayerConnection): void
  /** GC chamável à mão: quem agenda é o processo (main.ts), nunca este módulo. */
  sweep(): void
  /** Relógio da partida: pulo quem deixou o prazo vencer; agendado pelo main.ts. */
  checkDeadlines(): void
  /** Leitura para os testes: a sala pelo código, sem cópia. */
  getRoom(code: string): Room | undefined
  rooms(): Room[]
}

type CreateMessage = Extract<ClientMessage, { type: 'create' }>
type JoinMessage = Extract<ClientMessage, { type: 'join' }>
type RejoinMessage = Extract<ClientMessage, { type: 'rejoin' }>

/** Alfabeto de códigos sem caracteres ambíguos (I, L, O, 0 e 1 ficam fora). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const CODE_LENGTH = 4
const MAX_ROOMS = 100
const DEFAULT_SCORE_LIMIT = 50
/** Tempo por turno quando o create não traz um válido (em segundos). */
const DEFAULT_TURN_SECONDS = 30
const NAME_MAX_LENGTH = 20
/** GC: sala de lobby sem ninguém há mais de 5 minutos. */
const LOBBY_EMPTY_LIMIT_MS = 5 * 60 * 1000
/** GC: sala com partida e ninguém conectado há mais de 10 minutos. */
const IN_GAME_EMPTY_LIMIT_MS = 10 * 60 * 1000

/** Número em [0, 1) vindo de bytes criptográficos; o Math.random do servidor. */
function cryptoRandom(): number {
  return randomBytes(4).readUInt32BE(0) / 2 ** 32
}

export function createRoomStore(options: RoomStoreOptions = {}): RoomStore {
  const rng = options.rng ?? cryptoRandom
  const scoreLimitDefault = options.scoreLimitDefault ?? DEFAULT_SCORE_LIMIT
  const turnSecondsDefault = options.turnSecondsDefault ?? DEFAULT_TURN_SECONDS
  const now = options.now ?? (() => Date.now())
  const rooms = new Map<string, Room>()
  /** Índice conexão → onde ela está sentada; quem nunca sentou não está aqui. */
  const seatByConn = new Map<PlayerConnection, { room: Room; seat: Seat }>()

  function attach(conn: PlayerConnection, room: Room, seat: Seat): void {
    seatByConn.set(conn, { room, seat })
  }

  /** Desanexa a conexão, sem mexer em `connected` (isso é do chamador). */
  function detach(conn: PlayerConnection): void {
    seatByConn.delete(conn)
  }

  // Formatação de saída: sempre objetos ServerMessage tipados e JSON.stringify.
  // Os tipos garantem a forma; não há re-checagem com guard na saída.
  function send(conn: PlayerConnection, message: ServerMessage): void {
    conn.send(JSON.stringify(message))
  }

  function sendError(conn: PlayerConnection, code: ErrorCode): void {
    send(conn, { type: 'error', code })
  }

  function roomView(room: Room): RoomView {
    return {
      code: room.code,
      hostId: room.hostId,
      scoreLimit: room.scoreLimit,
      turnSeconds: room.turnSeconds,
      players: room.seats.map((seat) => ({
        id: seat.playerId,
        name: seat.name,
        connected: seat.connected,
      })),
    }
  }

  /**
   * O prazo que este lugar recebe. Nos turnos é um só para todos: o do jogador
   * da vez, que aparece no painel de espera de quem aguarda. Na olhada inicial
   * cada pendente recebe o próprio (todos anclados no mesmo instante) e quem
   * já concluiu não recebe nenhum.
   */
  function deadlineFor(room: Room, playerId: string): TurnDeadline | null {
    const game = room.game
    if (!game || room.turnSeconds === 0 || !room.deadline) return null
    const { playerId: named, endsAt } = room.deadline
    if (named !== null) {
      return { playerId: named, endsAt, serverNow: now() }
    }
    const index = game.players.findIndex((player) => player.id === playerId)
    if (index === -1 || game.setupDone[index]) return null
    return { playerId, endsAt, serverNow: now() }
  }

  /** A partida como um lugar a vê: parte pública + visão privada dele. */
  function gameSyncOf(room: Room, playerId: string): GameSync | null {
    if (!room.game) return null
    return {
      table: publicView(room.game),
      view: viewFor(room.game, playerId),
      turnDeadline: deadlineFor(room, playerId),
    }
  }

  /**
   * Reancora o prazo da sala no estado atual. A chave muda só quando muda
   * quem precisa agir, então uma ação dentro do mesmo turno não recomeça o
   * relógio — e a olhada inicial inteira corre no instante do começo da rodada.
   */
  function refreshDeadline(room: Room): void {
    const game = room.game
    if (!game || room.turnSeconds === 0) {
      room.deadline = null
      return
    }
    const ms = room.turnSeconds * 1000
    if (game.phase === 'setup') {
      const pending = game.setupDone.some((done) => !done)
      const key = `setup:${game.round}`
      if (!pending) {
        room.deadline = null
      } else if (room.deadline?.key !== key) {
        room.deadline = { key, playerId: null, endsAt: now() + ms }
      }
      return
    }
    const actorId = game.players[game.actorIndex]?.id
    if (!actorId || game.phase === 'round-over' || game.phase === 'game-over') {
      room.deadline = null
      return
    }
    const key = `turn:${game.round}:${actorId}`
    // A chave igual não basta: se o registro aponta para outro jogador (só
    // acontece corrompido), reconstrói com janela nova — recuperação segura.
    if (room.deadline?.key !== key || room.deadline?.playerId !== actorId) {
      room.deadline = { key, playerId: actorId, endsAt: now() + ms }
    }
  }

  /**
   * Cada conexão recebe a sua própria cópia do sync (a visão privada é por
   * jogador). `except` evita sync duplicado para quem acabou de receber um.
   */
  function broadcastSync(room: Room, except?: PlayerConnection): void {
    for (const seat of room.seats) {
      if (!seat.conn || seat.conn === except) continue
      send(seat.conn, {
        type: 'sync',
        room: roomView(room),
        game: gameSyncOf(room, seat.playerId),
      })
    }
  }

  function sendJoinedAndSync(room: Room, seat: Seat): void {
    const conn = seat.conn
    if (!conn) return
    send(conn, {
      type: 'joined',
      playerId: seat.playerId,
      token: seat.token,
      room: roomView(room),
    })
    send(conn, {
      type: 'sync',
      room: roomView(room),
      game: gameSyncOf(room, seat.playerId),
    })
  }

  function newToken(): string {
    return randomBytes(16).toString('base64url')
  }

  function generateCode(): string {
    // Retry em colisão: o código é a chave da sala, precisa ser único.
    for (;;) {
      let code = ''
      for (let index = 0; index < CODE_LENGTH; index++) {
        code += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)]
      }
      if (!rooms.has(code)) return code
    }
  }

  /** Nome válido: algo entre 1 e 20 caracteres depois do trim. */
  function trimName(name: string): string | null {
    const trimmed = name.trim()
    return trimmed.length >= 1 && trimmed.length <= NAME_MAX_LENGTH ? trimmed : null
  }

  /** Só inteiro positivo vale; qualquer outra coisa cai no limite padrão. */
  function clampScoreLimit(value: number | undefined): number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 1
      ? value
      : scoreLimitDefault
  }

  /** Inteiro a partir de zero vale (0 é sem limite); o resto cai no padrão. */
  function clampTurnSeconds(value: number | undefined): number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0
      ? value
      : turnSecondsDefault
  }

  /**
   * Primeiro id p1..p6 livre. Recalcular pela posição da fila trocaria o id de
   * quem já está sentado; procurar um id livre mantém os lugares estáveis
   * mesmo depois de saídas no lobby.
   */
  function nextPlayerId(room: Room): string {
    for (let number = 1; number <= MAX_PLAYERS; number++) {
      const id = `p${number}`
      if (!room.seats.some((seat) => seat.playerId === id)) return id
    }
    // Inalcançável: o join recusa sala cheia antes de pedir um id.
    throw new Error('Não há lugar livre numa sala que deveria ter vaga.')
  }

  function markConnected(room: Room): void {
    room.lastConnectedAt = now()
    room.emptySince = null
  }

  /** Só interessa quando o último socket foi embora; é o relógio do sweep. */
  function markDisconnected(room: Room): void {
    if (!room.seats.some((seat) => seat.conn)) room.emptySince = now()
  }

  function handleCreate(conn: PlayerConnection, message: CreateMessage): void {
    // Create de conexão já sentada é bug de cliente, como join repetido.
    if (seatByConn.has(conn)) {
      sendError(conn, 'invalid-message')
      return
    }
    const name = trimName(message.name)
    if (!name) {
      sendError(conn, 'bad-name')
      return
    }
    if (rooms.size >= MAX_ROOMS) {
      conn.close(1013, 'servidor cheio')
      return
    }
    const seat: Seat = { playerId: 'p1', name, token: newToken(), connected: true, conn }
    const room: Room = {
      code: generateCode(),
      hostId: seat.playerId,
      scoreLimit: clampScoreLimit(message.scoreLimit),
      turnSeconds: clampTurnSeconds(message.turnSeconds),
      seats: [seat],
      game: null,
      deadline: null,
      lastConnectedAt: now(),
      emptySince: null,
    }
    rooms.set(room.code, room)
    attach(conn, room, seat)
    sendJoinedAndSync(room, seat)
  }

  function handleJoin(conn: PlayerConnection, message: JoinMessage): void {
    if (seatByConn.has(conn)) {
      // Join de quem já tem lugar é bug de cliente: não vira rejoin implícito.
      sendError(conn, 'invalid-message')
      return
    }
    const room = rooms.get(message.code.trim().toUpperCase())
    if (!room) {
      sendError(conn, 'room-not-found')
      return
    }
    // Só o fim de jogo aceita gente nova: os lugares entram para a próxima.
    if (room.game && room.game.phase !== 'game-over') {
      sendError(conn, 'already-started')
      return
    }
    if (room.seats.length >= MAX_PLAYERS) {
      sendError(conn, 'room-full')
      return
    }
    const name = trimName(message.name)
    if (!name) {
      sendError(conn, 'bad-name')
      return
    }
    const lower = name.toLowerCase()
    if (room.seats.some((seat) => seat.name.toLowerCase() === lower)) {
      sendError(conn, 'name-taken')
      return
    }
    const seat: Seat = {
      playerId: nextPlayerId(room),
      name,
      token: newToken(),
      connected: true,
      conn,
    }
    room.seats.push(seat)
    markConnected(room)
    attach(conn, room, seat)
    sendJoinedAndSync(room, seat)
    broadcastSync(room, conn)
  }

  function handleRejoin(conn: PlayerConnection, message: RejoinMessage): void {
    if (seatByConn.has(conn)) {
      sendError(conn, 'invalid-message')
      return
    }
    const room = rooms.get(message.code.trim().toUpperCase())
    if (!room) {
      sendError(conn, 'room-not-found')
      return
    }
    const seat = room.seats.find((candidate) => candidate.playerId === message.playerId)
    // Token é o único teste de identidade: sem lugar ou token diferente, igual.
    if (!seat || seat.token !== message.token) {
      sendError(conn, 'bad-token')
      return
    }
    if (seat.conn && seat.conn !== conn) {
      // O socket antigo perdeu o lugar: fecha e a conexão nova assume.
      const replaced = seat.conn
      detach(replaced)
      replaced.close(4000, 'substituído')
    }
    seat.conn = conn
    seat.connected = true
    markConnected(room)
    attach(conn, room, seat)
    sendJoinedAndSync(room, seat)
    broadcastSync(room, conn)
  }

  function handleLeave(conn: PlayerConnection): void {
    const session = seatByConn.get(conn)
    if (!session) {
      sendError(conn, 'not-in-room')
      return
    }
    const { room, seat } = session
    detach(conn)
    seat.conn = null
    if (room.game) {
      // Em jogo o lugar permanece: a mão dele existe no estado e o token
      // permite reconectar. Sai só a linha — e a vez (ou a olhada) que era
      // dele não espera por quem já foi: o pulo sai na hora, como faria o
      // relógio no prazo.
      seat.connected = false
      room.game = forfeitPendingTurn(room.game, seat.playerId)
      // Partida com menos de dois lugares vivos não continua: encerra a sala
      // e avisa quem ficou, em vez de deixá-lo numa mesa impossível.
      const remaining = room.seats.filter((other) => other.conn !== null)
      if (remaining.length < MIN_PLAYERS) {
        for (const other of remaining) {
          if (other.conn) sendError(other.conn, 'room-closed')
        }
        destroyRoom(room)
        return
      }
      refreshDeadline(room)
    } else {
      room.seats = room.seats.filter((other) => other !== seat)
      if (room.seats.length === 0) {
        destroyRoom(room)
        return
      }
      // O anfitrião é sempre o primeiro lugar restante.
      if (room.hostId === seat.playerId) room.hostId = room.seats[0].playerId
    }
    markDisconnected(room)
    broadcastSync(room)
  }

  /** Quem sai em jogo não segura a mesa: se a vez (ou a olhada) era dele, o pulo sai na hora. */
  function forfeitPendingTurn(game: GameState, playerId: string): GameState {
    const index = game.players.findIndex((player) => player.id === playerId)
    if (index === -1) return game
    if (game.phase === 'setup') {
      return game.setupDone[index] ? game : forfeitTurn(game, playerId)
    }
    if (
      (game.phase === 'turn' || game.phase === 'decide' || game.phase === 'turn-end') &&
      game.actorIndex === index
    ) {
      return forfeitTurn(game, playerId)
    }
    return game
  }

  /** O anfitrião encerra a sala de vez: cada conectado recebe o motivo. */
  function handleCloseRoom(conn: PlayerConnection): void {
    const session = seatByConn.get(conn)
    if (!session) {
      sendError(conn, 'not-in-room')
      return
    }
    const { room, seat } = session
    if (room.hostId !== seat.playerId) {
      sendError(conn, 'not-host')
      return
    }
    // A mensagem chega antes do socket cair: o cliente volta ao lobby com
    // "sala encerrada" em vez de recusar o rejoin numa sala que já não existe.
    for (const other of room.seats) {
      if (other.conn) sendError(other.conn, 'room-closed')
    }
    destroyRoom(room)
  }

  function handleStart(conn: PlayerConnection): void {
    const session = seatByConn.get(conn)
    if (!session) {
      sendError(conn, 'not-in-room')
      return
    }
    const { room, seat } = session
    if (seat.playerId !== room.hostId) {
      sendError(conn, 'not-host')
      return
    }
    if (room.seats.length < MIN_PLAYERS) {
      sendError(conn, 'not-enough-players')
      return
    }
    // Em partida em andamento não redistribui; depois do game-over, sim, com
    // os mesmos lugares e o placar zerado pelo próprio createGame.
    if (room.game && room.game.phase !== 'game-over') {
      sendError(conn, 'already-started')
      return
    }
    room.game = createGame(
      {
        players: room.seats.map(({ playerId, name }) => ({ id: playerId, name })),
        scoreLimit: room.scoreLimit,
      },
      rng,
    )
    // A olhada inicial já corre contra o relógio: ninguém segura o começo.
    refreshDeadline(room)
    broadcastSync(room)
  }

  function handleAction(conn: PlayerConnection, action: Action): void {
    const session = seatByConn.get(conn)
    if (!session) {
      sendError(conn, 'not-in-room')
      return
    }
    const { room, seat } = session
    const game = room.game
    if (!game) {
      // Sentado, mas no lobby: não há partida para receber jogada.
      sendError(conn, 'not-in-room')
      return
    }
    // O cliente não escolhe quem joga: o playerId vem do lugar da conexão.
    const owned: Action =
      action.type === 'next-round' ? { type: 'next-round' } : { ...action, playerId: seat.playerId }
    try {
      room.game = applyAction(game, owned, rng)
    } catch {
      // RuleError ou qualquer falha do motor: recusa só ao remetente, o
      // estado da sala fica intacto e o processo nem fica sabendo.
      sendError(conn, 'game-error')
      return
    }
    // O prazo segue o estado novo: mudou a vez, reancora antes do sync.
    refreshDeadline(room)
    broadcastSync(room)
  }

  function handleMessage(conn: PlayerConnection, raw: string): void {
    let message: unknown
    try {
      message = JSON.parse(raw)
    } catch {
      sendError(conn, 'invalid-message')
      return
    }
    if (!isClientMessage(message)) {
      sendError(conn, 'invalid-message')
      return
    }
    // Cinto de segurança: nenhum caminho aqui pode derrubar o processo. Só o
    // handleAction mapeia falha de motor para game-error; o resto nunca
    // deveria lançar, e se lançar, a resposta errada ainda é melhor que a queda.
    try {
      switch (message.type) {
        case 'create':
          handleCreate(conn, message)
          break
        case 'join':
          handleJoin(conn, message)
          break
        case 'rejoin':
          handleRejoin(conn, message)
          break
        case 'leave':
          handleLeave(conn)
          break
        case 'close-room':
          handleCloseRoom(conn)
          break
        case 'start':
          handleStart(conn)
          break
        case 'action':
          handleAction(conn, message.action)
          break
      }
    } catch {
      sendError(conn, 'invalid-message')
    }
  }

  function handleDisconnect(conn: PlayerConnection): void {
    const session = seatByConn.get(conn)
    // Nunca sentou (create/join recusados) ou o lugar já foi assumido por
    // outra conexão no rejoin: não há nada a anunciar.
    if (!session) return
    const { room, seat } = session
    if (seat.conn !== conn) return
    detach(conn)
    seat.conn = null
    seat.connected = false
    markDisconnected(room)
    broadcastSync(room)
  }

  /** Destrói a sala e fecha os sockets que ainda estiverem nela. */
  function destroyRoom(room: Room): void {
    rooms.delete(room.code)
    for (const seat of room.seats) {
      if (!seat.conn) continue
      detach(seat.conn)
      seat.conn.close(4001, 'sala encerrada')
      seat.conn = null
      seat.connected = false
    }
  }

  function sweep(): void {
    const instant = now()
    for (const room of [...rooms.values()]) {
      if (room.emptySince === null) continue
      const limit = room.game ? IN_GAME_EMPTY_LIMIT_MS : LOBBY_EMPTY_LIMIT_MS
      if (instant - room.emptySince > limit) destroyRoom(room)
    }
  }

  /**
   * O relógio da partida: pula quem deixou o prazo vencer. Quem agenda é o
   * processo (main.ts), nunca este módulo — mesmo contrato do sweep. O store é
   * single-threaded, então aqui nunca há corrida com uma ação a caminho: ou a
   * ação chegou primeiro (e o prazo já foi reancorado), ou o pulo sai primeiro.
   */
  function checkDeadlines(): void {
    const instant = now()
    for (const room of [...rooms.values()]) {
      const game = room.game
      if (!game || room.turnSeconds === 0) continue
      if (!room.deadline || room.deadline.endsAt > instant) continue
      try {
        if (room.deadline.playerId === null) {
          // Olhada inicial: o prazo é comum, vários pendentes podem vencer no
          // mesmo tique. Pula um a um até não sobrar pendente ou sair do setup.
          let current = game
          while (current.phase === 'setup') {
            const index = current.setupDone.findIndex((done) => !done)
            if (index === -1) break
            current = forfeitTurn(current, current.players[index].id)
          }
          room.game = current
        } else {
          // Nos turnos, pulo só quem o prazo nomeia e que ainda esteja na vez:
          // se a sala mudou entre um tique e outro, reancora sem pular ninguém.
          const actor = game.players[game.actorIndex]
          if (room.deadline.playerId === actor?.id) {
            room.game = forfeitTurn(game, room.deadline.playerId)
          }
        }
      } catch {
        // Nada aqui deve lançar; se lançar, o reancora abaixo devolve a sala
        // a um prazo consistente e o laço segue para as outras salas.
      }
      refreshDeadline(room)
      broadcastSync(room)
    }
  }

  return {
    handleMessage,
    handleDisconnect,
    sweep,
    checkDeadlines,
    getRoom: (code: string) => rooms.get(code.trim().toUpperCase()),
    rooms: () => [...rooms.values()],
  }
}

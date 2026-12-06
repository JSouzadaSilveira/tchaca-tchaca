// O relógio da partida: prazos por turno, pulo de quem deixa vencer e os
// cantos (olhada em grupo, volta do tchaca, desconexão, corrida com ação).
// Tudo com relógio injetado, sem esperar segundo nenhum.
import { describe, expect, it } from 'vitest'
import { createSeededRng } from '../../engine'
import type { TurnDeadline } from '../../protocol/messages'
import { createRoomStore, type RoomStore } from '../rooms'
import { fakeConnection, joinedOf, lastSync, seatConnections } from './fakes'

/** Sala de 4 com partida aberta, relógio avançável e segundos por turno. */
function salaComPartida(turnSeconds?: number, tickSecondsDefault?: number) {
  let clock = 0
  const options: Record<string, unknown> = { rng: createSeededRng(1), now: () => clock }
  if (tickSecondsDefault !== undefined) options.turnSecondsDefault = tickSecondsDefault
  const store = createRoomStore(options)
  let code = ''
  const host = fakeConnection(() => store.getRoom(code)?.game ?? null)
  const payload: Record<string, unknown> = { type: 'create', name: 'Ana' }
  if (turnSeconds !== undefined) payload.turnSeconds = turnSeconds
  store.handleMessage(host.conn, JSON.stringify(payload))
  code = joinedOf(host).code
  const seats = [host]
  for (const name of ['Bia', 'Ciro', 'Duda']) {
    const seat = fakeConnection(() => store.getRoom(code)?.game ?? null)
    store.handleMessage(seat.conn, JSON.stringify({ type: 'join', code, name }))
    seats.push(seat)
  }
  store.handleMessage(seats[0].conn, JSON.stringify({ type: 'start' }))
  return { store, code, seats, avancar: (ms: number) => (clock += ms), agora: () => clock }
}

const raw = (message: object) => JSON.stringify(message)

/** Ação do lugar indicado, com playerId qualquer (o servidor sobrescreve). */
function agir(store: RoomStore, conn: { send: (p: string) => void }, action: object): void {
  store.handleMessage(conn as never, raw({ type: 'action', action }))
}

/** Prazo no último sync de um lugar. */
function prazoOf(fake: ReturnType<typeof fakeConnection>): TurnDeadline | null {
  return lastSync(fake).game?.turnDeadline ?? null
}

describe('ajuste de tempo por turno', () => {
  it('create guarda turnSeconds: válido, zero e inválido cai no padrão', () => {
    let clock = 0
    const store = createRoomStore({ rng: createSeededRng(1), now: () => clock })
    const payloads = [
      { type: 'create', name: 'Ana', turnSeconds: 15 },
      { type: 'create', name: 'Bia', turnSeconds: 0 },
      { type: 'create', name: 'Ciro', turnSeconds: -30 },
      { type: 'create', name: 'Duda', turnSeconds: 2.5 },
      { type: 'create', name: 'Eva' },
    ]
    for (const payload of payloads) {
      const fake = fakeConnection()
      store.handleMessage(fake.conn, JSON.stringify(payload))
    }
    // 15 vale; 0 é sem limite; os demais caem no padrão de 30.
    expect(store.rooms().map((room) => room.turnSeconds)).toEqual([15, 0, 30, 30, 30])
  })

  it('a sala anuncia turnSeconds a todos os lugares', () => {
    const { store, code, seats } = salaComPartida(15)
    for (const seat of seats) {
      expect(lastSync(seat).room.turnSeconds).toBe(15)
    }
    expect(store.getRoom(code)?.turnSeconds).toBe(15)
  })
})

describe('prazo na olhada inicial', () => {
  it('cada pendente recebe o próprio prazo e quem concluiu não recebe', () => {
    const { store, seats } = salaComPartida(15)
    const sentados = seatConnections(seats)
    // Todos os 4 pendentes recebem prazo âncora no começo da rodada.
    const prazos = seats.map((seat) => prazoOf(seat))
    for (let index = 0; index < seats.length; index++) {
      expect(prazos[index]?.playerId).toBe(sentados[index].playerId)
      expect(prazos[index]?.endsAt).toBe(prazos[0]?.endsAt)
    }
    // O primeiro conclui e para de receber prazo.
    const primeiro = sentados[0]
    agir(store, primeiro.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 0 })
    agir(store, primeiro.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 1 })
    agir(store, primeiro.fake.conn, { type: 'setup-done', playerId: 'x' })
    expect(prazoOf(seats[0])).toBeNull()
    // Os demais continuam com o mesmo instante de antes.
    expect(prazoOf(seats[1])?.endsAt).toBe(prazos[1]?.endsAt)
  })
})

describe('prazo nos turnos', () => {
  it('todos recebem o prazo do jogador da vez e o pulo chega como evento', () => {
    const { store, code, seats, avancar } = salaComPartida(15)
    const sentados = seatConnections(seats)
    // Todos concluem a olhada na mão para chegar aos turnos.
    for (const seat of sentados) {
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 0 })
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 1 })
      agir(store, seat.fake.conn, { type: 'setup-done', playerId: 'x' })
    }
    const game = store.getRoom(code)?.game
    if (!game || game.phase !== 'turn') throw new Error('os turnos não começaram')
    const actorId = game.players[game.actorIndex].id

    // Todos veem o mesmo prazo: o do jogador da vez, 15 s à frente.
    for (const seat of seats) {
      const prazo = prazoOf(seat)
      expect(prazo?.playerId).toBe(actorId)
      expect(prazo?.endsAt).toBe(prazoOf(seats[0])?.endsAt)
    }

    // O tempo vence: o relógio pula o jogador da vez.
    avancar(15_001)
    store.checkDeadlines()
    const depois = store.getRoom(code)?.game
    if (!depois) throw new Error('partida sumiu')
    expect(depois.players[depois.actorIndex].id).not.toBe(actorId)
    for (const seat of seats) {
      const sync = lastSync(seat)
      const evento = sync.game?.table.log.find((entry) => entry.type === 'turn-forfeit')
      expect(evento && evento.type === 'turn-forfeit' ? evento.playerId : null).toBe(actorId)
      // O prazo novo já é do jogador seguinte.
      expect(sync.game?.turnDeadline?.playerId).toBe(depois.players[depois.actorIndex].id)
    }
  })

  it('ação bem-sucedida reancora o prazo no novo jogador da vez', () => {
    const { store, code, seats, avancar, agora } = salaComPartida(15)
    const sentados = seatConnections(seats)
    for (const seat of sentados) {
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 0 })
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 1 })
      agir(store, seat.fake.conn, { type: 'setup-done', playerId: 'x' })
    }
    const antes = prazoOf(seats[0])
    const actor = seatOf(sentados, store, code)
    avancar(5_000)
    // O jogador da vez vira carta: o mesmo turno continua, prazo intacto...
    agir(store, actor.fake.conn, { type: 'flip', playerId: 'x' })
    expect(prazoOf(seats[0])?.endsAt).toBe(antes?.endsAt)
    // ...e ao terminar o turno, o prazo reancora no seguinte com o relógio novo.
    agir(store, actor.fake.conn, { type: 'discard-flipped', playerId: 'x' })
    agir(store, actor.fake.conn, { type: 'end-turn', playerId: 'x' })
    const depois = store.getRoom(code)?.game
    if (!depois) throw new Error('partida sumiu')
    const proximo = depois.players[depois.actorIndex].id
    expect(prazoOf(seats[0])?.playerId).toBe(proximo)
    expect(prazoOf(seats[0])?.endsAt).toBe(agora() + 15_000)
    expect(prazoOf(seats[0])?.serverNow).toBe(agora())
  })

  it('a ação que chega no mesmo tique vale; o que sobrar do turno é pulado', () => {
    const { store, code, seats, avancar } = salaComPartida(15)
    const sentados = seatConnections(seats)
    for (const seat of sentados) {
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 0 })
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 1 })
      agir(store, seat.fake.conn, { type: 'setup-done', playerId: 'x' })
    }
    avancar(15_000) // exatamente no instante do vencimento
    const game = store.getRoom(code)?.game
    if (!game) throw new Error('partida sumiu')
    const actorId = game.players[game.actorIndex].id
    const seat = sentados.find((candidate) => candidate.playerId === actorId)
    if (!seat) throw new Error('ator sem conexão')
    // A ação processa antes do tique: vale, sem erro nenhum...
    agir(store, seat.fake.conn, { type: 'flip', playerId: 'x' })
    expect(seat.fake.errors()).toEqual([])
    // ...mas o prazo é do turno inteiro: o decide que sobrou é pulado.
    store.checkDeadlines()
    const log = lastSync(seats[0]).game?.table.log ?? []
    expect(log.some((entry) => entry.type === 'flip')).toBe(true)
    const forfeit = log.find((entry) => entry.type === 'turn-forfeit')
    expect(forfeit && forfeit.type === 'turn-forfeit' ? forfeit.playerId : null).toBe(actorId)
  })

  it('prazo dessincronizado do estado só reancora, nunca pula', () => {
    const { store, code, seats, avancar } = salaComPartida(15)
    const sentados = seatConnections(seats)
    for (const seat of sentados) {
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 0 })
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 1 })
      agir(store, seat.fake.conn, { type: 'setup-done', playerId: 'x' })
    }
    const game = store.getRoom(code)?.game
    if (!game) throw new Error('partida sumiu')
    const actorId = game.players[game.actorIndex].id
    // O prazo aponta para outro jogador (estado impossível em produção).
    const room = store.getRoom(code)
    if (!room?.deadline) throw new Error('sem prazo')
    room.deadline.playerId = 'p-alheio'
    avancar(20_000)
    expect(() => store.checkDeadlines()).not.toThrow()
    const depois = store.getRoom(code)?.game
    expect(depois?.players[depois.actorIndex].id).toBe(actorId)
    const log = lastSync(seats[0]).game?.table.log ?? []
    expect(log.some((entry) => entry.type === 'turn-forfeit')).toBe(false)
    // Reancorado no ator de verdade.
    expect(room.deadline?.playerId).toBe(actorId)
  })

  it('desconectar não pausa o prazo: o pulo sai e o rejoin vê no histórico', () => {
    const { store, code, seats, avancar } = salaComPartida(15)
    const sentados = seatConnections(seats)
    for (const seat of sentados) {
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 0 })
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 1 })
      agir(store, seat.fake.conn, { type: 'setup-done', playerId: 'x' })
    }
    const game = store.getRoom(code)?.game
    if (!game) throw new Error('partida sumiu')
    const actorId = game.players[game.actorIndex].id
    const actor = sentados.find((candidate) => candidate.playerId === actorId)
    if (!actor) throw new Error('ator sem conexão')

    store.handleDisconnect(actor.fake.conn)
    avancar(15_001)
    store.checkDeadlines()
    const log = lastSync(seats[0]).game?.table.log ?? []
    const evento = log.find((entry) => entry.type === 'turn-forfeit')
    expect(evento && evento.type === 'turn-forfeit' ? evento.playerId : null).toBe(actorId)

    // O lugar continua dele: rejoin mostra o pulo e o prazo do turno novo.
    const reconectado = fakeConnection(() => store.getRoom(code)?.game ?? null)
    const joined = seats
      .flatMap((seat) => seat.messages())
      .find((message) => message.type === 'joined' && message.playerId === actorId)
    if (!joined || joined.type !== 'joined') {
      throw new Error('joined do ator não encontrado')
    }
    store.handleMessage(
      reconectado.conn,
      raw({ type: 'rejoin', code, playerId: joined.playerId, token: joined.token }),
    )
    const sync = lastSync(reconectado)
    expect(sync.game?.table.log.some((entry) => entry.type === 'turn-forfeit')).toBe(true)
    expect(sync.game?.turnDeadline?.playerId).not.toBe(actorId)
  })
})

describe('pulo na olhada e casos especiais', () => {
  it('vários pendentes vencem juntos e viram um pulo só no tique', () => {
    const { store, code, seats, avancar } = salaComPartida(15)
    avancar(15_001)
    store.checkDeadlines()
    const game = store.getRoom(code)?.game
    if (!game) throw new Error('partida sumiu')
    // Todos foram pulados de uma vez e os turnos começaram.
    expect(game.phase).toBe('turn')
    expect(game.setupDone.every(Boolean)).toBe(true)
    const pulos = (lastSync(seats[0]).game?.table.log ?? []).filter(
      (entry) => entry.type === 'look-forfeit',
    )
    expect(pulos).toHaveLength(4)
  })

  it('turnSeconds 0 não traz prazo e ninguém é pulado', () => {
    const { store, code, seats, avancar } = salaComPartida(0)
    const sentados = seatConnections(seats)
    expect(prazoOf(seats[0])).toBeNull()
    for (const seat of sentados) {
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 0 })
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 1 })
      agir(store, seat.fake.conn, { type: 'setup-done', playerId: 'x' })
    }
    avancar(10 * 60_000)
    store.checkDeadlines()
    const game = store.getRoom(code)?.game
    if (!game) throw new Error('partida sumiu')
    expect(game.phase).toBe('turn')
    expect(lastSync(seats[0]).game?.turnDeadline ?? null).toBeNull()
    const log = lastSync(seats[0]).game?.table.log ?? []
    expect(log.some((entry) => entry.type === 'turn-forfeit')).toBe(false)
  })

  it('a volta do tchaca fechada por pulos acaba a rodada', () => {
    const { store, code, seats, avancar } = salaComPartida(15)
    const sentados = seatConnections(seats)
    for (const seat of sentados) {
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 0 })
      agir(store, seat.fake.conn, { type: 'setup-peek', playerId: 'x', slot: 1 })
      agir(store, seat.fake.conn, { type: 'setup-done', playerId: 'x' })
    }
    // Quem abre age rápido e pede tchaca-tchaca (quem abre não é sempre p1).
    const primeiro = seatOf(sentados, store, code)
    agir(store, primeiro.fake.conn, { type: 'flip', playerId: 'x' })
    agir(store, primeiro.fake.conn, { type: 'discard-flipped', playerId: 'x' })
    agir(store, primeiro.fake.conn, { type: 'tchaca', playerId: 'x' })

    // Os outros três deixam o tempo vencer, um turno cada.
    for (let turno = 0; turno < 3; turno++) {
      avancar(15_001)
      store.checkDeadlines()
    }
    const game = store.getRoom(code)?.game
    expect(game?.phase).toBe('round-over')
    expect(game?.roundResult?.callerId).toBe(primeiro.playerId)
    // Fase pública não tem prazo; a próxima rodada continua possível.
    expect(prazoOf(seats[0])).toBeNull()
    agir(store, sentados[1].fake.conn, { type: 'next-round' })
    expect(store.getRoom(code)?.game?.phase).toBe('setup')
  })

  it('turnSecondsDefault do store vale quando o create não traz nada', () => {
    const { store, seats } = salaComPartida(undefined, 45)
    expect(store.rooms()[0].turnSeconds).toBe(45)
    expect(lastSync(seats[0]).room.turnSeconds).toBe(45)
  })
})

/** A conexão sentada que é o jogador da vez agora. */
function seatOf(
  sentados: ReturnType<typeof seatConnections>,
  store: RoomStore,
  code: string,
): (typeof sentados)[number] {
  const game = store.getRoom(code)?.game
  if (!game) throw new Error('partida sumiu')
  const actorId = game.players[game.actorIndex].id
  const seat = sentados.find((candidate) => candidate.playerId === actorId)
  if (!seat) throw new Error(`nenhuma conexão para ${actorId}`)
  return seat
}

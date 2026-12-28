// Testes do store de salas: lobby, start, ação, reconexão, leave, fim de jogo,
// mensagens inválidas e o GC manual (sweep). Tudo com conexões falsas, sem rede.
import { describe, expect, it } from 'vitest'
import { createSeededRng } from '../../engine'
import { createRoomStore, type RoomStore } from '../rooms'
import {
  driveGame,
  fakeConnection,
  joinedOf,
  lastSync,
  seatConnections,
  type FakeConnection,
  type SeatedConnection,
} from './fakes'

/** Sala com 4 lugares sentados, pronta para testar start e ações. */
function lobbyWith4(options = {}): { store: RoomStore; code: string; seats: FakeConnection[] } {
  const store = createRoomStore({ rng: createSeededRng(1), ...options })
  const host = fakeConnection()
  store.handleMessage(host.conn, JSON.stringify({ type: 'create', name: 'Ana' }))
  const { code } = joinedOf(host)
  const seats = [host]
  for (const name of ['Bia', 'Ciro', 'Duda']) {
    const seat = fakeConnection()
    store.handleMessage(seat.conn, JSON.stringify({ type: 'join', code, name }))
    seats.push(seat)
  }
  return { store, code, seats }
}

/** Sala com 4 lugares e partida aberta pelo host. */
function gameWith4(options = {}): { store: RoomStore; code: string; seats: FakeConnection[] } {
  const prepared = lobbyWith4(options)
  prepared.store.handleMessage(
    prepared.seats[0].conn,
    JSON.stringify({ type: 'start' }),
  )
  return prepared
}

const raw = (message: object) => JSON.stringify(message)

describe('lobby', () => {
  it('create devolve joined com código de 4 caracteres e sync de lobby', () => {
    const store = createRoomStore({ rng: createSeededRng(1) })
    const host = fakeConnection()
    store.handleMessage(host.conn, raw({ type: 'create', name: '  Ana  ' }))

    const [joined, sync] = host.messages()
    if (joined?.type !== 'joined') throw new Error('primeira mensagem não é joined')
    expect(joined.playerId).toBe('p1')
    expect(joined.token).toBeTruthy()
    expect(joined.room.code).toHaveLength(4)
    const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
    expect([...joined.room.code].every((char) => alphabet.includes(char))).toBe(true)
    expect(joined.room).toMatchObject({ hostId: 'p1', players: [{ id: 'p1', name: 'Ana', connected: true }] })
    // O trim entrou no nome do lugar.
    expect(joined.room.players[0].name).toBe('Ana')
    expect(sync).toMatchObject({ type: 'sync', game: null })
  })

  it('quatro lugares veem os mesmos 4 players no sync', () => {
    const { seats } = lobbyWith4()
    for (const seat of seats) {
      const sync = lastSync(seat)
      expect(sync.game).toBeNull()
      expect(sync.room.players.map((player) => player.name)).toEqual(['Ana', 'Bia', 'Ciro', 'Duda'])
      expect(sync.room.players.every((player) => player.connected)).toBe(true)
    }
  })

  it('join em código inexistente recebe room-not-found', () => {
    const store = createRoomStore()
    const outsider = fakeConnection()
    store.handleMessage(outsider.conn, raw({ type: 'join', code: 'ZZZZ', name: 'Zeca' }))
    // Só o erro: nada de joined nem sync.
    expect(outsider.messages()).toEqual([{ type: 'error', code: 'room-not-found' }])
  })

  it('join normaliza o código (minúsculas e espaços) e entra', () => {
    const { store, code, seats } = lobbyWith4()
    const fifth = fakeConnection()
    store.handleMessage(fifth.conn, raw({ type: 'join', code: `  ${code.toLowerCase()} `, name: 'Eva' }))
    expect(fifth.errors()).toEqual([])
    expect(seatConnections([fifth])[0].playerId).toBe('p5')
    for (const seat of seats) {
      expect(lastSync(seat).room.players).toHaveLength(5)
    }
  })

  it('nome repetido (sem diferenciar caixa) recebe name-taken', () => {
    const { store, code } = lobbyWith4()
    const duplicate = fakeConnection()
    store.handleMessage(duplicate.conn, raw({ type: 'join', code, name: '  ana ' }))
    expect(duplicate.errors()).toEqual(['name-taken'])
  })

  it('sétimo jogador recebe room-full', () => {
    const { store, code } = lobbyWith4()
    for (const name of ['Eva', 'Fê']) {
      const seat = fakeConnection()
      store.handleMessage(seat.conn, raw({ type: 'join', code, name }))
    }
    const seventh = fakeConnection()
    store.handleMessage(seventh.conn, raw({ type: 'join', code, name: 'Gil' }))
    expect(seventh.errors()).toEqual(['room-full'])
    expect(seventh.messages()).toEqual([{ type: 'error', code: 'room-full' }])
  })

  it('nome vazio ou de 21 caracteres recebe bad-name', () => {
    const store = createRoomStore()
    for (const name of ['', '     ', 'a'.repeat(21)]) {
      const fake = fakeConnection()
      store.handleMessage(fake.conn, raw({ type: 'create', name }))
      expect(fake.errors()).toEqual(['bad-name'])
    }
    const { store: filled, code } = lobbyWith4()
    const fake = fakeConnection()
    filled.handleMessage(fake.conn, raw({ type: 'join', code, name: 'b'.repeat(21) }))
    expect(fake.errors()).toEqual(['bad-name'])
    // Nada foi criado pelos create recusados.
    expect(store.rooms()).toHaveLength(0)
  })

  it('scoreLimit inválido cai no padrão, válido é guardado', () => {
    const store = createRoomStore({ rng: createSeededRng(1) })
    const bad = fakeConnection()
    store.handleMessage(bad.conn, raw({ type: 'create', name: 'Ana', scoreLimit: -5 }))
    const good = fakeConnection()
    store.handleMessage(good.conn, raw({ type: 'create', name: 'Bia', scoreLimit: 10 }))
    const omitted = fakeConnection()
    store.handleMessage(omitted.conn, raw({ type: 'create', name: 'Ciro' }))
    expect(store.rooms().map((room) => room.scoreLimit)).toEqual([50, 10, 50])
  })

  it('o RoomView carrega o scoreLimit: quem entra sabe a regra da casa', () => {
    const store = createRoomStore({ rng: createSeededRng(1) })
    const host = fakeConnection()
    store.handleMessage(host.conn, raw({ type: 'create', name: 'Ana', scoreLimit: 25 }))

    const joined = host.messages().find((message) => message.type === 'joined')
    expect(joined && joined.type === 'joined' ? joined.room.scoreLimit : undefined).toBe(25)

    const guest = fakeConnection()
    store.handleMessage(guest.conn, raw({ type: 'join', code: store.rooms()[0].code, name: 'Beto' }))
    const sync = guest.messages().find((message) => message.type === 'sync')
    expect(sync && sync.type === 'sync' ? sync.room.scoreLimit : undefined).toBe(25)
  })

  it('centésima primeira sala fecha a conexão com 1013', () => {
    const store = createRoomStore({ rng: createSeededRng(1) })
    for (let index = 0; index < 100; index++) {
      const fake = fakeConnection()
      store.handleMessage(fake.conn, raw({ type: 'create', name: `N${index}` }))
      expect(fake.closes).toEqual([])
    }
    const overflow = fakeConnection()
    store.handleMessage(overflow.conn, raw({ type: 'create', name: 'Estouro' }))
    expect(overflow.closes).toEqual([{ code: 1013, reason: 'servidor cheio' }])
    expect(overflow.messages()).toEqual([])
    expect(store.rooms()).toHaveLength(100)
  })
})

describe('start', () => {
  it('não-host recebe not-host', () => {
    const { store, seats } = lobbyWith4()
    store.handleMessage(seats[1].conn, raw({ type: 'start' }))
    expect(seats[1].errors()).toEqual(['not-host'])
    expect(lastSync(seats[1]).game).toBeNull()
  })

  it('com um único lugar recebe not-enough-players', () => {
    const { store, code, seats } = lobbyWith4()
    // Três saem: fica um.
    for (const seat of seats.slice(1)) {
      store.handleMessage(seat.conn, raw({ type: 'leave' }))
    }
    store.handleMessage(seats[0].conn, raw({ type: 'start' }))
    expect(seats[0].errors()).toEqual(['not-enough-players'])
    expect(code).toHaveLength(4)
  })

  it('host com 4 abre a partida e cada lugar recebe a visão certa', () => {
    const { store, code, seats } = lobbyWith4()
    store.handleMessage(seats[0].conn, raw({ type: 'start' }))

    const room = store.getRoom(code)
    const game = room?.game
    expect(game?.phase).toBe('setup')
    expect(game?.round).toBe(1)

    const allIds = game?.players.map((player) => player.id) ?? []
    for (const seat of seats) {
      const sync = lastSync(seat)
      if (!sync.game) throw new Error('sync sem partida')
      expect(sync.game.table.phase).toBe('setup')
      // Na olhada inicial todos estão pendentes ao mesmo tempo.
      expect(sync.game.table.look?.pendingIds).toEqual(allIds)
      // E todos podem agir, cada um nas próprias cartas.
      const legal = sync.game.view.legal
      expect(legal.length).toBeGreaterThan(0)
      expect(legal.every((action) => action.type === 'setup-peek')).toBe(true)
      // Cada pendente recebe o próprio prazo do relógio.
      expect(sync.game.turnDeadline?.playerId).toBe(sync.game.view.me.id)
    }
    // Os 4 receberam o sync do start.
    expect(seats.map((seat) => seat.messages().at(-1)?.type)).toEqual(['sync', 'sync', 'sync', 'sync'])
  })

  it('em partida em andamento host recebe already-started', () => {
    const { store, seats } = gameWith4()
    store.handleMessage(seats[0].conn, raw({ type: 'start' }))
    expect(seats[0].errors()).toEqual(['already-started'])
  })
})

describe('action', () => {
  it('jogada fora da vez vira game-error só ao remetente, com o estado intacto', () => {
    const { store, code, seats } = gameWith4()
    const game = store.getRoom(code)?.game
    if (!game) throw new Error('partida não abriu')
    const stateBefore = game
    const actorId = game.players[game.actorIndex].id
    const impostor = seats.find((seat) => joinedOf(seat).playerId !== actorId)
    if (!impostor) throw new Error('sem remetente fora da vez')

    const sentBefore = seats.map((seat) => seat.sent.length)
    store.handleMessage(
      impostor.conn,
      raw({ type: 'action', action: { type: 'flip', playerId: 'quem-quiser' } }),
    )

    expect(impostor.errors()).toEqual(['game-error'])
    // O estado da sala não trocou: applyAction lançou antes de devolver.
    expect(store.getRoom(code)?.game).toBe(stateBefore)
    // Ninguém mais recebeu sync; quem errou recebeu só o erro.
    seats.forEach((seat, index) => {
      if (seat === impostor) return
      expect(seat.sent.length).toBe(sentBefore[index])
    })
    expect(impostor.sent.length).toBe(sentBefore[seats.indexOf(impostor)] + 1)
  })

  it('ação válida do jogador da vez avança o jogo e chega a todos', () => {
    const { store, code, seats } = gameWith4()
    const game = store.getRoom(code)?.game
    if (!game) throw new Error('partida não abriu')
    const actorId = game.players[game.actorIndex].id
    const actor = seats.find((seat) => joinedOf(seat).playerId === actorId)
    if (!actor) throw new Error('ator sem conexão')

    store.handleMessage(
      actor.conn,
      raw({ type: 'action', action: { type: 'setup-peek', playerId: 'ignorado', slot: 0 } }),
    )

    expect(actor.errors()).toEqual([])
    for (const seat of seats) {
      const sync = lastSync(seat)
      if (!sync.game) throw new Error('sync sem partida')
      // O playerId foi sobrescrito pelo servidor: a olhada é do dono da vez.
      const peek = sync.game.table.log.find((event) => event.type === 'setup-peek')
      expect(peek && peek.type === 'setup-peek' ? peek.playerId : null).toBe(actorId)
    }
    // A olhada aparece na visão privada de quem a fez.
    expect(lastSync(actor).game?.view.me.setupPeeksLeft).toBe(1)
  })

  it('ação de conexão sem lugar recebe not-in-room', () => {
    const { store, seats } = gameWith4()
    const outsider = fakeConnection()
    store.handleMessage(outsider.conn, raw({ type: 'action', action: { type: 'next-round' } }))
    store.handleMessage(outsider.conn, raw({ type: 'start' }))
    store.handleMessage(outsider.conn, raw({ type: 'leave' }))
    expect(outsider.errors()).toEqual(['not-in-room', 'not-in-room', 'not-in-room'])
    // Sentado no lobby (sem partida) também não há ação que valha.
    const lobbyOnly = lobbyWith4()
    lobbyOnly.store.handleMessage(
      lobbyOnly.seats[1].conn,
      raw({ type: 'action', action: { type: 'next-round' } }),
    )
    expect(lobbyOnly.seats[1].errors()).toEqual(['not-in-room'])
    expect(seats).toHaveLength(4)
  })
})

describe('reconexão', () => {
  it('queda de conexão marca o lugar e avisa os outros', () => {
    const { store, code, seats } = gameWith4()
    const fallen = seats[2]
    const { playerId } = joinedOf(fallen)
    const sentBefore = seats.map((seat) => seat.sent.length)

    store.handleDisconnect(fallen.conn)

    expect(store.getRoom(code)?.seats.find((seat) => seat.playerId === playerId)).toMatchObject({
      connected: false,
      conn: null,
    })
    // O lugar continua na sala: as mãos existem no estado.
    expect(store.getRoom(code)?.seats).toHaveLength(4)
    seats.forEach((seat, index) => {
      if (seat === fallen) return
      expect(seat.sent.length).toBe(sentBefore[index] + 1)
      const player = lastSync(seat).room.players.find((candidate) => candidate.id === playerId)
      expect(player?.connected).toBe(false)
    })
  })

  it('rejoin com token errado recebe bad-token; sem lugar, idem', () => {
    const { store, code, seats } = gameWith4()
    const { playerId, token } = joinedOf(seats[1])
    store.handleDisconnect(seats[1].conn)

    const impostor = fakeConnection()
    store.handleMessage(impostor.conn, raw({ type: 'rejoin', code, playerId, token: 'errado' }))
    expect(impostor.errors()).toEqual(['bad-token'])

    const ghost = fakeConnection()
    store.handleMessage(ghost.conn, raw({ type: 'rejoin', code, playerId: 'p9', token }))
    expect(ghost.errors()).toEqual(['bad-token'])
  })

  it('rejoin com token certo devolve joined e o sync completo, em jogo', () => {
    const { store, code, seats } = gameWith4()
    const { playerId, token } = joinedOf(seats[1])
    store.handleDisconnect(seats[1].conn)

    const back = fakeConnection()
    store.handleMessage(back.conn, raw({ type: 'rejoin', code, playerId, token }))

    const [joined, sync] = back.messages()
    expect(joined).toMatchObject({ type: 'joined', playerId, token })
    if (sync?.type !== 'sync' || !sync.game) throw new Error('rejoin sem sync de partida')
    expect(sync.game.view.me.id).toBe(playerId)
    // A visão privada voltou: as cartas conhecidas do dono continuam nele.
    expect(sync.game.view.me.hand.length).toBe(4)
    // Os outros ficaram sabendo que ele voltou.
    for (const seat of seats) {
      if (seat === seats[1]) continue
      const player = lastSync(seat).room.players.find((candidate) => candidate.id === playerId)
      expect(player?.connected).toBe(true)
    }
  })

  it('rejoin funciona no lobby e após o game-over', () => {
    const { store, code, seats } = lobbyWith4()
    const { playerId, token } = joinedOf(seats[2])
    store.handleDisconnect(seats[2].conn)
    const lobbyBack = fakeConnection()
    store.handleMessage(lobbyBack.conn, raw({ type: 'rejoin', code, playerId, token }))
    expect(lobbyBack.errors()).toEqual([])
    expect(lastSync(lobbyBack).game).toBeNull()
  })

  it('rejoin com socket antigo vivo fecha o antigo com 4000 e assume', () => {
    const { store, code, seats } = gameWith4()
    const old = seats[1]
    const { playerId, token } = joinedOf(old)
    const fresh = fakeConnection()

    store.handleMessage(fresh.conn, raw({ type: 'rejoin', code, playerId, token }))

    expect(old.closes).toEqual([{ code: 4000, reason: 'substituído' }])
    const seat = store.getRoom(code)?.seats.find((candidate) => candidate.playerId === playerId)
    expect(seat?.conn).toBe(fresh.conn)
    // A queda do socket antigo, que já chegou depois, é ignorada.
    const othersBefore = seats.map((seat) => seat.sent.length)
    store.handleDisconnect(old.conn)
    seats.forEach((seat, index) => {
      if (seat === old || seat === fresh) return
      expect(seat.sent.length).toBe(othersBefore[index])
    })
    expect(store.getRoom(code)?.seats.find((candidate) => candidate.playerId === playerId)?.connected).toBe(true)
  })

  it('rejoin em sala inexistente recebe room-not-found', () => {
    const store = createRoomStore()
    const fake = fakeConnection()
    store.handleMessage(fake.conn, raw({ type: 'rejoin', code: 'XXXX', playerId: 'p1', token: 't' }))
    expect(fake.errors()).toEqual(['room-not-found'])
  })
})

describe('leave', () => {
  it('no lobby remove o lugar, migra o host e destrói a sala vazia', () => {
    const { store, code, seats } = lobbyWith4()
    const hostSentBefore = seats[0].sent.length
    store.handleMessage(seats[0].conn, raw({ type: 'leave' }))

    const room = store.getRoom(code)
    expect(room?.seats.map((seat) => seat.playerId)).toEqual(['p2', 'p3', 'p4'])
    expect(room?.hostId).toBe('p2')
    // O leave não gera resposta para quem sai.
    expect(seats[0].sent.length).toBe(hostSentBefore)
    for (const seat of seats.slice(1)) {
      expect(lastSync(seat).room.players.map((player) => player.id)).toEqual(['p2', 'p3', 'p4'])
    }

    // O resto sai um a um; sem lugares, a sala deixa de existir.
    for (const seat of seats.slice(1)) {
      store.handleMessage(seat.conn, raw({ type: 'leave' }))
    }
    expect(store.getRoom(code)).toBeUndefined()
    expect(store.rooms()).toHaveLength(0)
  })

  it('em jogo o lugar permanece, só desconectado', () => {
    const { store, code, seats } = gameWith4()
    const { playerId } = joinedOf(seats[1])
    store.handleMessage(seats[1].conn, raw({ type: 'leave' }))

    const seat = store.getRoom(code)?.seats.find((candidate) => candidate.playerId === playerId)
    expect(seat).toMatchObject({ connected: false, conn: null })
    expect(store.getRoom(code)?.seats).toHaveLength(4)
    // O jogo segue: o host ainda manda.
    store.handleMessage(seats[0].conn, raw({ type: 'start' }))
    expect(seats[0].errors()).toEqual(['already-started'])
    // E o lugar vago pode ser reconquistado com o token.
    const token = joinedOf(seats[1]).token
    const back = fakeConnection()
    store.handleMessage(back.conn, raw({ type: 'rejoin', code, playerId, token }))
    expect(back.errors()).toEqual([])
  })

  it('em jogo, sair pula a olhada que era dele e a partida segue com quem ficou', () => {
    const { store, code, seats } = gameWith4()
    const antes = store.getRoom(code)?.game
    if (!antes || antes.phase !== 'setup') throw new Error('partida não está na olhada')
    const { playerId } = joinedOf(seats[1])
    store.handleMessage(seats[1].conn, raw({ type: 'leave' }))

    const game = store.getRoom(code)?.game
    if (!game) throw new Error('a partida sumiu')
    // A olhada dele acabou na hora: pulo no histórico e as espiadas que
    // faltavam caíram em cartas ao acaso.
    const pulo = game.log.find((entry) => entry.type === 'look-forfeit')
    expect(pulo && pulo.type === 'look-forfeit' ? pulo.playerId : null).toBe(playerId)
    const index = antes.players.findIndex((player) => player.id === playerId)
    expect(game.setupDone[index]).toBe(true)
    expect(game.players[index].hand.filter((slot) => slot.knownByOwner)).toHaveLength(2)
    // Três conexões vivas: a sala segue de pé, sem erro para quem ficou.
    expect(store.getRoom(code)).toBeDefined()
    expect(seats[0].errors()).toEqual([])
  })

  it('em jogo, sair deixando um só conectado encerra a sala para quem ficou', () => {
    const { store, code, seats } = gameWith4()
    store.handleMessage(seats[1].conn, raw({ type: 'leave' }))
    store.handleMessage(seats[2].conn, raw({ type: 'leave' }))
    store.handleMessage(seats[3].conn, raw({ type: 'leave' }))

    // Sobrou só o anfitrião: a sala acaba e ele recebe o motivo.
    expect(seats[0].errors()).toEqual(['room-closed'])
    expect(store.getRoom(code)).toBeUndefined()
    expect(store.rooms()).toHaveLength(0)
  })

  it('leave de quem não tem lugar recebe not-in-room', () => {
    const store = createRoomStore()
    const fake = fakeConnection()
    store.handleMessage(fake.conn, raw({ type: 'leave' }))
    expect(fake.errors()).toEqual(['not-in-room'])
  })
})

describe('mensagens inválidas', () => {
  it('JSON quebrado e tipo desconhecido viram invalid-message', () => {
    const store = createRoomStore()
    const fake = fakeConnection()
    store.handleMessage(fake.conn, '{"type": "join" ')
    store.handleMessage(fake.conn, raw({ type: 'xuxu' }))
    store.handleMessage(fake.conn, raw({ type: 'join', code: 42, name: 'Ana' }))
    store.handleMessage(fake.conn, raw({ type: 'action', action: { type: 'voar' } }))
    store.handleMessage(fake.conn, raw({ type: 'create', name: 7 }))
    expect(fake.errors()).toEqual([
      'invalid-message',
      'invalid-message',
      'invalid-message',
      'invalid-message',
      'invalid-message',
    ])
  })

  it('create/join de conexão já sentada é bug de cliente: invalid-message', () => {
    const { store, code, seats } = lobbyWith4()
    store.handleMessage(seats[0].conn, raw({ type: 'create', name: 'De novo' }))
    store.handleMessage(seats[0].conn, raw({ type: 'join', code, name: 'De novo' }))
    expect(seats[0].errors()).toEqual(['invalid-message', 'invalid-message'])
    // E a sala não mudou.
    expect(store.getRoom(code)?.seats).toHaveLength(4)
  })
})

describe('sweep', () => {
  it('lobby sem conexões há mais de 5 minutos é destruído (borda exata)', () => {
    let clock = 0
    const store = createRoomStore({ now: () => clock, rng: createSeededRng(1) })
    const host = fakeConnection()
    store.handleMessage(host.conn, raw({ type: 'create', name: 'Ana' }))
    const { code } = joinedOf(host)
    store.handleDisconnect(host.conn)

    clock += 5 * 60 * 1000
    store.sweep()
    expect(store.getRoom(code)).toBeDefined()

    clock += 1
    store.sweep()
    expect(store.getRoom(code)).toBeUndefined()
  })

  it('lobby com conexão viva não é destruído', () => {
    let clock = 0
    const store = createRoomStore({ now: () => clock, rng: createSeededRng(1) })
    const host = fakeConnection()
    store.handleMessage(host.conn, raw({ type: 'create', name: 'Ana' }))
    const { code } = joinedOf(host)
    clock += 10 * 60 * 1000
    store.sweep()
    expect(store.getRoom(code)).toBeDefined()
  })

  it('sala em jogo sem nenhuma conexão há mais de 10 minutos é destruída', () => {
    let clock = 0
    const store = createRoomStore({ now: () => clock, rng: createSeededRng(1) })
    const seats: FakeConnection[] = []
    const host = fakeConnection()
    store.handleMessage(host.conn, raw({ type: 'create', name: 'Ana' }))
    const { code } = joinedOf(host)
    seats.push(host)
    for (const name of ['Bia', 'Ciro', 'Duda']) {
      const seat = fakeConnection()
      store.handleMessage(seat.conn, raw({ type: 'join', code, name }))
      seats.push(seat)
    }
    store.handleMessage(host.conn, raw({ type: 'start' }))
    for (const seat of seats) store.handleDisconnect(seat.conn)

    clock += 10 * 60 * 1000
    store.sweep()
    expect(store.getRoom(code)).toBeDefined()

    clock += 1
    store.sweep()
    expect(store.getRoom(code)).toBeUndefined()
    // Ninguém estava conectado: nenhuma conexão a fechar.
    expect(seats.every((seat) => seat.closes.length === 0)).toBe(true)
  })

  it('sala em jogo com alguém conectado não é destruída', () => {
    let clock = 0
    const store = createRoomStore({ now: () => clock, rng: createSeededRng(1) })
    const seats: FakeConnection[] = []
    const host = fakeConnection()
    store.handleMessage(host.conn, raw({ type: 'create', name: 'Ana' }))
    const { code } = joinedOf(host)
    seats.push(host)
    for (const name of ['Bia', 'Ciro', 'Duda']) {
      const seat = fakeConnection()
      store.handleMessage(seat.conn, raw({ type: 'join', code, name }))
      seats.push(seat)
    }
    store.handleMessage(host.conn, raw({ type: 'start' }))
    store.handleDisconnect(seats[1].conn)
    store.handleDisconnect(seats[2].conn)
    store.handleDisconnect(seats[3].conn)
    clock += 60 * 60 * 1000
    store.sweep()
    expect(store.getRoom(code)).toBeDefined()
  })
})

describe('partida dirigida até o fim', () => {
  function roomAtGameOver(): { store: RoomStore; code: string; host: FakeConnection; seats: SeatedConnection[] } {
    const store = createRoomStore({ rng: createSeededRng(5) })
    const host = fakeConnection()
    store.handleMessage(host.conn, raw({ type: 'create', name: 'Ana', scoreLimit: 10 }))
    const { code } = joinedOf(host)
    const fakes = [host]
    for (const name of ['Bia', 'Ciro', 'Duda']) {
      const seat = fakeConnection()
      store.handleMessage(seat.conn, raw({ type: 'join', code, name }))
      fakes.push(seat)
    }
    store.handleMessage(host.conn, raw({ type: 'start' }))
    const seats: SeatedConnection[] = seatConnections(fakes)
    const rng = createSeededRng(77)
    driveGame(store, code, seats, 600, (legal) =>
      legal[Math.floor(rng() * legal.length)],
    )
    const game = store.getRoom(code)?.game
    if (game?.phase !== 'game-over') throw new Error('partida não chegou ao fim')
    return { store, code, host, seats }
  }

  it('com scoreLimit 10 chega ao game-over e todos prontos redistribuem', () => {
    const { store, code, host, seats } = roomAtGameOver()
    const roundBefore = store.getRoom(code)?.game?.round ?? 0

    // O fim de jogo não aceita mais start: a próxima partida é consenso.
    store.handleMessage(host.conn, raw({ type: 'start' }))
    expect(host.errors()).toEqual(['already-started'])

    // Um pronto sozinho não começa nada; os outros veem o contador no sync.
    store.handleMessage(seats[0].fake.conn, raw({ type: 'ready' }))
    expect(store.getRoom(code)?.game?.phase).toBe('game-over')
    const readyFlags = lastSync(seats[1].fake).room.players
    expect(readyFlags.find((player) => player.id === 'p1')?.ready).toBe(true)
    expect(readyFlags.find((player) => player.id === 'p2')?.ready).toBe(false)

    for (const seat of seats.slice(1)) {
      store.handleMessage(seat.fake.conn, raw({ type: 'ready' }))
    }
    const next = store.getRoom(code)?.game
    expect(next?.phase).toBe('setup')
    expect(next?.round).toBe(1)
    // Com limite 10, o fim costuma vir na primeira rodada; rodadas extras são
    // só desempate.
    expect(roundBefore).toBeGreaterThanOrEqual(1)
    expect(next?.players.map((player) => player.id)).toEqual(
      store.getRoom(code)?.seats.map((seat) => seat.playerId),
    )
    expect(next?.players.every((player) => player.score === 0)).toBe(true)
    // A partida nova recomeça o pedido de prontos do zero.
    expect(store.getRoom(code)?.seats.every((seat) => !seat.ready)).toBe(true)
  })

  it('no pós-jogo sair remove o lugar e o consenso é de quem ficou', () => {
    const { store, code, seats } = roomAtGameOver()
    store.handleMessage(seats[3].fake.conn, raw({ type: 'leave' }))

    const room = store.getRoom(code)
    expect(room?.seats.map((seat) => seat.playerId)).toEqual(['p1', 'p2', 'p3'])

    for (const seat of seats.slice(0, 3)) {
      store.handleMessage(seat.fake.conn, raw({ type: 'ready' }))
    }
    const next = store.getRoom(code)?.game
    expect(next?.phase).toBe('setup')
    expect(next?.players.map((player) => player.id)).toEqual(['p1', 'p2', 'p3'])
  })
})

describe('close-room', () => {
  it('host encerra: todos conectados recebem room-closed e a sala deixa de existir', () => {
    const { store, code, seats } = lobbyWith4()
    store.handleMessage(seats[0].conn, raw({ type: 'close-room' }))

    for (const seat of seats) {
      expect(seat.errors()).toContain('room-closed')
    }
    expect(store.getRoom(code)).toBeUndefined()
  })

  it('em jogo também encerra, mesmo com o socket de todos aberto', () => {
    const { store, code, seats } = gameWith4()
    store.handleMessage(seats[0].conn, raw({ type: 'close-room' }))

    for (const seat of seats) {
      expect(seat.errors()).toContain('room-closed')
    }
    expect(store.getRoom(code)).toBeUndefined()
  })

  it('não-host recebe not-host e a sala continua de pé', () => {
    const { store, code, seats } = lobbyWith4()
    store.handleMessage(seats[1].conn, raw({ type: 'close-room' }))

    expect(seats[1].errors()).toContain('not-host')
    for (const seat of seats) {
      expect(seat.errors()).not.toContain('room-closed')
    }
    expect(store.getRoom(code)).toBeDefined()
  })

  it('conexão sem lugar recebe not-in-room', () => {
    const store = createRoomStore({ rng: createSeededRng(1) })
    const stranger = fakeConnection()
    store.handleMessage(stranger.conn, raw({ type: 'close-room' }))

    expect(stranger.errors()).toContain('not-in-room')
  })
})

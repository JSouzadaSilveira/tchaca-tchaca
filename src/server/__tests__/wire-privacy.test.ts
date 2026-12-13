// O teste mais importante do servidor: privacidade NO FIO. Uma partida real é
// dirigida por 40 jogadas, cada conexão falsa grava tudo que recebeu junto com
// o retrato do estado no instante do envio, e nenhuma carta pode aparecer numa
// mensagem para quem não devia vê-la.
//
// A conferência mensagem a mensagem (e não só no estado final) é necessária
// porque o motor poda o histórico em 60 eventos: uma carta pública na rodada 1
// pode não estar mais em publicCardIds do estado final, mas foi legítima na
// hora em que o sync saiu. O conjunto permitido de cada mensagem é exatamente
// `publicCardIds(estado do envio)` ∪ as 4 cartas do próprio destinatário ∪,
// para quem virou, a carta virada do instante (a compra do monte é privada) —
// inclusive as cartas escondidas da própria mão entram no permitido, porque
// vazar até carta escondida da própria mão seria vazamento.
import { describe, expect, it } from 'vitest'
import { createSeededRng, type Action, type GameState } from '../../engine'
import { checkNoLeak, checkTableInvariants } from '../../engine/__tests__/helpers'
import { createRoomStore } from '../rooms'
import { driveGame, fakeConnection, joinedOf, seatConnections } from './fakes'

/** Recolhe todo id de carta que apareça no JSON, como o helper do motor faz. */
function collectCardIds(value: unknown, into: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collectCardIds(item, into)
    return into
  }
  if (value === null || typeof value !== 'object') return into
  const record = value as Record<string, unknown>
  const looksLikeCard =
    typeof record.id === 'string' &&
    typeof record.suit === 'string' &&
    typeof record.rank === 'string'
  if (looksLikeCard) {
    into.add(record.id as string)
    return into
  }
  for (const item of Object.values(record)) collectCardIds(item, into)
  return into
}

describe('privacidade no fio', () => {
  it('40 jogadas reais não vaziam nenhuma carta escondida para ninguém', () => {
    const store = createRoomStore({ rng: createSeededRng(42) })
    let code = ''
    // O falso retrata o estado da sala no instante de cada envio.
    const readState = (): GameState | null => store.getRoom(code)?.game ?? null

    const host = fakeConnection(readState)
    // Limite alto: a partida não pode acabar antes das 40 jogadas do roteiro.
    store.handleMessage(host.conn, JSON.stringify({ type: 'create', name: 'Ana', scoreLimit: 500 }))
    code = joinedOf(host).code
    const fakes = [host]
    for (const name of ['Bia', 'Ciro', 'Duda']) {
      const seat = fakeConnection(readState)
      store.handleMessage(seat.conn, JSON.stringify({ type: 'join', code, name }))
      fakes.push(seat)
    }
    store.handleMessage(host.conn, JSON.stringify({ type: 'start' }))
    const seats = seatConnections(fakes)

    // Sorteio semeado entre as jogadas legais recebidas no fio: passa por
    // setup, peek, take-discard, keep-flipped, tchaca, round-over e next-round.
    const rng = createSeededRng(99)
    const choose = (legal: Action[]): Action => legal[Math.floor(rng() * legal.length)]
    const taken = driveGame(store, code, seats, 40, choose)
    expect(taken).toBe(40)

    const game = store.getRoom(code)?.game
    if (!game) throw new Error('a partida não existe')
    checkTableInvariants(game)
    checkNoLeak(game)

    // Agora o fio: cada payload de cada conexão só pode citar cartas públicas
    // do seu instante, as 4 cartas do próprio destinatário e — só para quem
    // virou — a carta virada do momento (a compra do monte é privada).
    let checked = 0
    for (const seat of seats) {
      for (const record of seat.fake.sent) {
        const allowed = new Set(record.publicIds)
        for (const id of record.handIds.get(seat.playerId) ?? []) allowed.add(id)
        if (record.flipped && record.flipped.actorId === seat.playerId) {
          allowed.add(record.flipped.cardId)
        }
        const ids = collectCardIds(JSON.parse(record.payload))
        for (const id of ids) {
          expect(
            allowed.has(id),
            `vazou a carta ${id} para ${seat.playerId} em: ${record.payload.slice(0, 200)}`,
          ).toBe(true)
          checked += 1
        }
      }
    }
    // Em 40 jogadas com 4 lugares tem carta no fio de sobra; se a varredura
    // não viu nenhuma, o teste não testou nada.
    expect(checked).toBeGreaterThan(200)
  })

  it('o sync privado de cada lugar só existe para ele: as visões diferem', () => {
    const store = createRoomStore({ rng: createSeededRng(7) })
    let code = ''
    const readState = (): GameState | null => store.getRoom(code)?.game ?? null
    const host = fakeConnection(readState)
    store.handleMessage(host.conn, JSON.stringify({ type: 'create', name: 'Ana' }))
    code = joinedOf(host).code
    const fakes = [host]
    for (const name of ['Bia', 'Ciro', 'Duda']) {
      const seat = fakeConnection(readState)
      store.handleMessage(seat.conn, JSON.stringify({ type: 'join', code, name }))
      fakes.push(seat)
    }
    store.handleMessage(host.conn, JSON.stringify({ type: 'start' }))

    // Cada sync é uma cópia própria: o mesmo payload não pode ser reusado.
    const payloads = fakes.map((fake) => fake.sent.at(-1)?.payload)
    expect(new Set(payloads).size).toBe(4)
    for (const fake of fakes) {
      const sync = fake.sent.at(-1)
      if (sync?.message.type !== 'sync' || !sync.message.game) {
        throw new Error('o último envio não é sync de partida')
      }
      expect(sync.message.game.view.me.id).toBe(joinedOf(fake).playerId)
    }
  })
})

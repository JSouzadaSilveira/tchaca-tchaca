// Falsos de conexão e dirigente de partida para os testes do servidor, sem
// rede nem processo. Cada falso grava tudo que o servidor lhe envia e, quando
// há partida no store, o retrato das cartas públicas e das mãos no instante
// do envio — é isso que permite conferir a privacidade no fio mensagem a
// mensagem, inclusive quando o histórico do motor já podou eventos antigos.
import type { Action, GameState } from '../../engine'
import { isPublicPhase } from '../../engine'
import { publicCardIds } from '../../engine/__tests__/helpers'
import type { ErrorCode, ServerMessage } from '../../protocol/messages'
import type { PlayerConnection, RoomStore } from '../rooms'

export interface CloseRecord {
  code?: number
  reason?: string
}

/** Uma mensagem enviada e o retrato do estado do store no mesmo instante. */
export interface SentRecord {
  payload: string
  message: ServerMessage
  /** Cartas públicas na hora do envio; vazio no lobby. */
  publicIds: Set<string>
  /** ids das cartas de cada mão, por jogador, na hora do envio. */
  handIds: Map<string, Set<string>>
  /** A compra do monte é privada: a carta virada e o único lugar que a vê. */
  flipped: { cardId: string; actorId: string } | null
}

export interface FakeConnection {
  conn: PlayerConnection
  sent: SentRecord[]
  closes: CloseRecord[]
  messages(): ServerMessage[]
  lastMessage(): ServerMessage | undefined
  errors(): ErrorCode[]
}

/** Mãos do estado como um mapa playerId → ids de cartas. */
function handIdsOf(state: GameState | null): Map<string, Set<string>> {
  const hands = new Map<string, Set<string>>()
  if (!state) return hands
  for (const player of state.players) {
    hands.set(player.id, new Set(player.hand.map((slot) => slot.card.id)))
  }
  return hands
}

/**
 * @param readState lê a partida atual do store; devolve null fora de jogo.
 *   O retrato é tirado dentro do send, depois que o store já aplicou a ação —
 *   por isso corresponde exatamente ao estado que gerou a mensagem.
 */
export function fakeConnection(readState: () => GameState | null = () => null): FakeConnection {
  const sent: SentRecord[] = []
  const closes: CloseRecord[] = []
  const conn: PlayerConnection = {
    send(payload) {
      const state = readState()
      sent.push({
        payload,
        message: JSON.parse(payload) as ServerMessage,
        publicIds: state ? publicCardIds(state) : new Set(),
        handIds: handIdsOf(state),
        flipped:
          state?.flipped && !isPublicPhase(state.phase)
            ? { cardId: state.flipped.id, actorId: state.players[state.actorIndex].id }
            : null,
      })
    },
    close(code, reason) {
      closes.push({ code, reason })
    },
  }
  return {
    conn,
    sent,
    closes,
    messages: () => sent.map((record) => record.message),
    lastMessage: () => sent.at(-1)?.message,
    errors: () =>
      sent.flatMap((record) => (record.message.type === 'error' ? [record.message.code] : [])),
  }
}

/** Credenciais que o servidor deu a uma conexão no `joined`. */
export function joinedOf(fake: FakeConnection): { playerId: string; token: string; code: string } {
  const joined = fake.messages().find((message) => message.type === 'joined')
  if (!joined || joined.type !== 'joined') throw new Error('A conexão não recebeu joined.')
  return { playerId: joined.playerId, token: joined.token, code: joined.room.code }
}

/** Último sync recebido por uma conexão. */
export function lastSync(fake: FakeConnection): Extract<ServerMessage, { type: 'sync' }> {
  const sync = fake.messages().findLast((message) => message.type === 'sync')
  if (!sync || sync.type !== 'sync') throw new Error('A conexão não recebeu sync.')
  return sync
}

export interface SeatedConnection {
  playerId: string
  fake: FakeConnection
}

/** Pareia cada falso com o lugar que o servidor lhe deu. */
export function seatConnections(fakes: FakeConnection[]): SeatedConnection[] {
  return fakes.map((fake) => ({ playerId: joinedOf(fake).playerId, fake }))
}

/**
 * Dirige a partida lendo os `view.legal` que chegaram no fio: identifica o
 * jogador da vez, pede uma ação ao `choose` e envia pelo store. Para no
 * game-over ou quando esgota `maxActions`; devolve quantas ações enviou.
 * Padrão de escolha: sorteio uniforme entre as legais, como no teste de
 * simulação do motor — passa por peek, take-discard, tchaca e next-round.
 */
export function driveGame(
  store: RoomStore,
  code: string,
  seats: SeatedConnection[],
  maxActions: number,
  choose: (legal: Action[]) => Action = (legal) => legal[0],
): number {
  let taken = 0
  for (let step = 0; step < maxActions; step++) {
    const game = store.getRoom(code)?.game
    if (!game || game.phase === 'game-over') break
    // Na olhada inicial todos agem ao mesmo tempo: quem ainda não concluiu
    // dirige; na volta da rodada (fase pública) qualquer sentado pede a
    // próxima; nos turnos, o jogador da vez.
    let senderId: string
    if (game.phase === 'setup') {
      const pending = lastSync(seats[0].fake).game?.table.look?.pendingIds ?? []
      senderId = seats.find((candidate) => pending.includes(candidate.playerId))?.playerId ?? seats[0].playerId
    } else if (game.phase === 'round-over') {
      senderId = seats[0].playerId
    } else {
      senderId = game.players[game.actorIndex].id
    }
    const seat = seats.find((candidate) => candidate.playerId === senderId)
    if (!seat) throw new Error(`Nenhuma conexão para ${senderId}.`)
    const legal = lastSync(seat.fake).game?.view.legal ?? []
    if (legal.length === 0) throw new Error(`${senderId} ficou sem jogada legal.`)
    store.handleMessage(seat.fake.conn, JSON.stringify({ type: 'action', action: choose(legal) }))
    taken += 1
  }
  return taken
}

// Sala esperando a partida: o código em destaque, os lugares na ordem da mesa
// e o botão de começar, que só o anfitrião tem.
import { MIN_PLAYERS } from '../../engine'
import { GAME_NAME, TEXT } from '../../i18n/pt-BR'
import type { RoomPlayerView } from '../../protocol/messages'
import { useOnline } from './online-context'
import { loadSession } from './session'

export function RoomScreen() {
  const { room, conn, send, leave, closeRoom } = useOnline()

  if (!room) return null

  // O id deste cliente veio no `joined` e mora na sessão guardada.
  const meId = loadSession()?.playerId ?? null
  const isHost = meId !== null && room.hostId === meId
  const missing = MIN_PLAYERS - room.players.length

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-8">
      <header className="text-center">
        <h1 className="text-4xl font-extrabold tracking-tight">{GAME_NAME}</h1>
        <p className="mt-1 text-sm text-cream-muted">{TEXT.online.room.codeHint}</p>
      </header>

      {/* Letra grande de propósito: alguém lê daqui e digita no outro aparelho. */}
      <section className="panel flex flex-col items-center gap-1" aria-label={TEXT.online.room.code}>
        <span className="text-sm font-semibold tracking-wide text-cream-muted uppercase">
          {TEXT.online.room.code}
        </span>
        <span className="text-5xl font-black tracking-[0.3em] text-gold">{room.code}</span>
        {/* A regra da casa, visível antes de começar. */}
        <span className="mt-1 text-xs text-cream-muted">
          {TEXT.online.room.turnTime(room.turnSeconds)}
        </span>
      </section>

      <section className="panel flex flex-col gap-2" aria-label={TEXT.online.room.players(room.players.length)}>
        <h2 className="font-bold">{TEXT.online.room.players(room.players.length)}</h2>
        <ul className="flex flex-col gap-2">
          {room.players.map((player) => (
            <SeatRow
              key={player.id}
              player={player}
              isHost={player.id === room.hostId}
              isMe={player.id === meId}
            />
          ))}
        </ul>
      </section>

      {isHost ? (
        <div className="flex flex-col gap-1">
          <button
            type="button"
            className="btn btn-primary text-lg"
            disabled={missing > 0}
            onClick={() => send({ type: 'start' })}
          >
            {TEXT.online.room.start}
          </button>
          {missing > 0 && (
            <p role="status" className="text-center text-sm text-cream-muted">
              {TEXT.online.room.missing(missing)}
            </p>
          )}
        </div>
      ) : (
        <p role="status" className="text-center text-lg text-cream-muted">
          {TEXT.online.room.waitingHost}
        </p>
      )}

      {conn !== 'online' && (
        <p role="status" className="text-center text-sm font-semibold text-gold" aria-live="polite">
          {conn === 'offline' ? TEXT.online.status.reconnecting : TEXT.online.status.connecting}
        </p>
      )}

      <button type="button" className="btn btn-quiet" onClick={leave}>
        {TEXT.online.room.leave}
      </button>

      {/* Válvula de escape do anfitrião: fecha a sala para todos de uma vez. */}
      {isHost && (
        <button type="button" className="btn btn-quiet" onClick={closeRoom}>
          {TEXT.online.room.closeRoom}
        </button>
      )}
    </div>
  )
}

/** Um lugar da sala: nome, marcadores e a luz de conexão. */
function SeatRow({ player, isHost, isMe }: { player: RoomPlayerView; isHost: boolean; isMe: boolean }) {
  return (
    <li className="flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 ring ring-white/10">
      <span
        aria-hidden="true"
        className={`h-2.5 w-2.5 shrink-0 rounded-full ${player.connected ? 'bg-gold' : 'bg-danger'}`}
      />
      <span className="font-semibold">{player.name}</span>
      {isMe && <span className="text-xs text-cream-muted">{TEXT.online.room.you}</span>}
      {isHost && (
        <span className="rounded bg-gold/20 px-1.5 py-0.5 text-[11px] font-bold text-gold uppercase">
          {TEXT.online.room.host}
        </span>
      )}
      {!player.connected && (
        <span className="ml-auto text-xs font-semibold text-danger">{TEXT.online.room.disconnected}</span>
      )}
    </li>
  )
}

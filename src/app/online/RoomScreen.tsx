// Sala esperando a partida: o código em destaque, os lugares na ordem da mesa
// e o botão de começar, que só o anfitrião tem.
import { useState } from 'react'
import { MIN_PLAYERS } from '../../engine'
import { GAME_NAME, TEXT } from '../../i18n/pt-BR'
import type { RoomPlayerView } from '../../protocol/messages'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { useOnline } from './online-context'
import { loadSession } from './session'

type Confirming = 'leave' | 'close' | null

export function RoomScreen() {
  const { room, conn, send, leave, closeRoom } = useOnline()
  // Destrutivos pedem confirmação: sair é reversível enquanto não começou;
  // encerrar para todos não tem volta nenhuma.
  const [confirming, setConfirming] = useState<Confirming>(null)

  if (!room) return null

  // O id deste cliente veio no `joined` e mora na sessão guardada.
  const meId = loadSession()?.playerId ?? null
  const isHost = meId !== null && room.hostId === meId
  const missing = MIN_PLAYERS - room.players.length

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-8">
      <header className="text-center">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">{GAME_NAME}</h1>
        <p className="mt-1 text-sm text-card-cream/70">{TEXT.online.room.codeHint}</p>
      </header>

      {/* Letra grande de propósito: alguém lê daqui e digita no outro aparelho. */}
      <section className="panel-cream flex flex-col items-center gap-1" aria-label={TEXT.online.room.code}>
        <span className="text-sm font-semibold tracking-wide text-card-ink/70 uppercase">
          {TEXT.online.room.code}
        </span>
        <span className="mt-1 inline-block rounded-2xl bg-card-ink px-6 py-2 shadow-[0_4px_0_0_var(--color-card-back-dark)]">
          <span className="font-display text-5xl font-black tracking-[0.3em] text-gold">{room.code}</span>
        </span>
        {/* A regra da casa, visível antes de começar. Dois spans: cada um é
            consultável pelo próprio texto nos testes. */}
        <div className="mt-2 flex items-center gap-2 text-xs text-card-ink/70">
          <span>{TEXT.online.room.scoreLimit(room.scoreLimit)}</span>
          <span aria-hidden="true">·</span>
          <span>{TEXT.online.room.turnTime(room.turnSeconds)}</span>
        </div>
      </section>

      <section className="panel-cream flex flex-col gap-2" aria-label={TEXT.online.room.players(room.players.length)}>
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
            <p role="status" className="text-center text-sm text-card-ink/70">
              {TEXT.online.room.missing(missing)}
            </p>
          )}
        </div>
      ) : (
        <p role="status" className="text-center text-lg text-card-cream/70">
          {TEXT.online.room.waitingHost}
        </p>
      )}

      {conn !== 'online' && (
        <p role="status" className="text-center text-sm font-semibold text-gold-dark" aria-live="polite">
          {conn === 'offline' ? TEXT.online.status.reconnecting : TEXT.online.status.connecting}
        </p>
      )}

      <button type="button" className="btn btn-ghost" onClick={() => setConfirming('leave')}>
        {TEXT.online.room.leave}
      </button>

      {/* Válvula de escape do anfitrião: fecha a sala para todos de uma vez. */}
      {isHost && (
        <button type="button" className="btn btn-ghost" onClick={() => setConfirming('close')}>
          {TEXT.online.room.closeRoom}
        </button>
      )}

      {confirming === 'leave' && (
        <ConfirmDialog
          title={TEXT.confirm.leaveRoomTitle}
          description={TEXT.confirm.leaveRoomText}
          confirmLabel={TEXT.confirm.leaveRoomConfirm}
          onConfirm={leave}
          onCancel={() => setConfirming(null)}
        />
      )}
      {confirming === 'close' && (
        <ConfirmDialog
          title={TEXT.confirm.closeRoomTitle}
          description={TEXT.confirm.closeRoomText}
          confirmLabel={TEXT.confirm.closeRoomConfirm}
          onConfirm={closeRoom}
          onCancel={() => setConfirming(null)}
        />
      )}
    </div>
  )
}

/** Um lugar da sala: nome, marcadores e a luz de conexão. */
function SeatRow({ player, isHost, isMe }: { player: RoomPlayerView; isHost: boolean; isMe: boolean }) {
  return (
    <li className="flex items-center gap-2 rounded-xl border-2 border-card-ink bg-white px-3 py-2">
      <span
        aria-hidden="true"
        className={`h-2.5 w-2.5 shrink-0 rounded-full ${player.connected ? 'bg-gold' : 'bg-danger'}`}
      />
      <span className="font-semibold">{player.name}</span>
      {isMe && <span className="text-xs text-card-ink/70">{TEXT.online.room.you}</span>}
      {isHost && (
        <span className="rounded border border-card-ink bg-gold px-1.5 py-0.5 text-[11px] font-bold text-card-ink uppercase">
          {TEXT.online.room.host}
        </span>
      )}
      {!player.connected && (
        <span className="ml-auto text-xs font-semibold text-card-red">{TEXT.online.room.disconnected}</span>
      )}
    </li>
  )
}

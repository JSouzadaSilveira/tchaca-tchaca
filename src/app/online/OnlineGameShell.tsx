// Espelho online do HotSeatShell: decide a tela pela fase, mas sem passar o
// aparelho. Cada cliente tem a própria visão o tempo inteiro, então nunca
// existe uma tela sem cartas por causa de vez — quem não está na vez vê o
// placar e o histórico enquanto espera.
import { type ReactNode } from 'react'
import { TEXT } from '../../i18n/pt-BR'
import { EventList } from '../components/EventLog'
import { Scoreboard } from '../components/Scoreboard'
import { useGame } from '../game-context'
import { playerName } from '../players'
import { GameOverScreen } from '../screens/GameOverScreen'
import { RoundSummaryScreen } from '../screens/RoundSummaryScreen'
import { TableScreen } from '../screens/TableScreen'
import { useOnline } from './online-context'
import { LookScreenOnline } from './LookScreenOnline'

export function OnlineGameShell() {
  const { game, room, conn, send, leave, closeRoom } = useOnline()
  const { view, table, resultOpen, revealResult } = useGame()

  if (!game || !view) return null

  const myId = view.me.id
  const isHost = room !== null && room.hostId === myId
  // Quem perdeu a conexão ainda tem o lugar: o banner espera a reconexão. A
  // queda deste próprio cliente é sinalizada por `conn`, não pelo nome dele.
  const offNames = (room?.players ?? [])
    .filter((player) => !player.connected && player.id !== myId)
    .map((player) => player.name)

  let content: ReactNode
  if (table.phase === 'setup') {
    // Todos olham ao mesmo tempo: quem ainda não concluiu vê a própria mão.
    content = view.me.setupDone ? <LookWaitingScreen /> : <LookScreenOnline />
  } else if (table.phase === 'round-over') {
    content = resultOpen ? <RoundSummaryScreen /> : <RoundOverScreen onReveal={revealResult} />
  } else if (table.phase === 'game-over') {
    // O anfitrião pede outra partida com `start`; o resto da mesa espera.
    content =
      isHost ? (
        <>
          <GameOverScreen onRestart={() => send({ type: 'start' })} />
          <div className="flex justify-center pb-6">
            <button type="button" className="btn btn-quiet" onClick={leave}>
              {TEXT.online.room.leave}
            </button>
          </div>
        </>
      ) : (
        <GameOverWaitingScreen onLeave={leave} />
      )
  } else {
    // A chave inclui o jogador da vez: online a fase `turn` se repete entre os
    // jogadores, e a remontagem precisa limpar as escolhas pendentes a cada vez.
    content = <TableScreen key={`${view.phase}:${table.actorId ?? ''}`} />
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {(offNames.length > 0 || conn !== 'online') && (
        <div className="flex flex-col gap-1 px-3 pt-3 sm:px-4">
          {offNames.length > 0 && (
            <p role="status" className="rounded-xl bg-danger/20 px-4 py-2 text-center text-sm font-semibold">
              {TEXT.online.status.disconnected(offNames.join(', '))}
            </p>
          )}
          {conn !== 'online' && (
            <p role="status" className="rounded-xl bg-gold/20 px-4 py-2 text-center text-sm font-semibold">
              {conn === 'offline' ? TEXT.online.status.reconnecting : TEXT.online.status.connecting}
            </p>
          )}
          {/* Com relógio, quem caiu tem o turno pulado no prazo; o fecho da
              sala continua sendo a válvula de escape do anfitrião. */}
          {offNames.length > 0 && isHost && (
            <button type="button" className="btn btn-quiet" onClick={closeRoom}>
              {TEXT.online.room.closeRoom}
            </button>
          )}
        </div>
      )}
      {content}
    </div>
  )
}

/** Eu já concluí; falta gente olhando. Placar e histórico não ficam vazios. */
function LookWaitingScreen() {
  const { table } = useGame()
  const pendingNames = (table.look?.pendingIds ?? []).map((pendingId) =>
    playerName(table.players, pendingId),
  )

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-5 px-4 py-8 text-center">
      <h1 className="text-3xl font-extrabold sm:text-4xl">{TEXT.look.title}</h1>
      <p className="text-lg text-cream-muted">{TEXT.look.waiting}</p>
      {pendingNames.length > 0 && (
        <p className="text-lg text-cream-muted">
          {TEXT.online.status.looking(pendingNames.length, pendingNames.join(', '))}
        </p>
      )}
      {table.look && (
        <p className="text-lg text-cream-muted">
          {TEXT.pass.lookProgress(
            table.players.length - table.look.pendingIds.length,
            table.players.length,
          )}
        </p>
      )}
      <section className="panel w-full text-left" aria-label={TEXT.pass.recent}>
        <h2 className="mb-2 text-sm font-semibold tracking-wide text-cream-muted uppercase">
          {TEXT.pass.recent}
        </h2>
        <EventList events={table.log} players={table.players} limit={5} />
      </section>
      <div className="w-full">
        <Scoreboard />
      </div>
    </div>
  )
}

/** Rodada acabou: o resultado fica fechado até este cliente pedir para ver. */
function RoundOverScreen({ onReveal }: { onReveal: () => void }) {
  const { table } = useGame()

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-5 px-4 py-8 text-center">
      <h1 className="text-3xl font-extrabold sm:text-4xl">{TEXT.pass.roundOver(table.round)}</h1>
      <p className="text-lg text-cream-muted">{TEXT.online.status.roundOverHint}</p>
      <button type="button" className="btn btn-primary px-8 text-xl" onClick={onReveal}>
        {TEXT.pass.reveal}
      </button>
      <section className="panel w-full text-left" aria-label={TEXT.pass.recent}>
        <h2 className="mb-2 text-sm font-semibold tracking-wide text-cream-muted uppercase">
          {TEXT.pass.recent}
        </h2>
        <EventList events={table.log} players={table.players} limit={3} />
      </section>
      <div className="w-full">
        <Scoreboard />
      </div>
    </div>
  )
}

/** Fim de jogo para quem não é anfitrião: resultado visto, mesa espera outro começo. */
function GameOverWaitingScreen({ onLeave }: { onLeave: () => void }) {
  const { table } = useGame()
  const winner = table.winnerIds[0] ? playerName(table.players, table.winnerIds[0]) : null

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-5 px-4 py-8 text-center">
      <h1 className="text-3xl font-extrabold sm:text-4xl">{TEXT.gameOver.title}</h1>
      {winner && <p className="text-2xl font-bold text-gold">{TEXT.gameOver.wins(winner)}</p>}
      <p className="text-lg text-cream-muted">{TEXT.online.gameOver.waiting}</p>
      <div className="w-full">
        <Scoreboard />
      </div>
      <button type="button" className="btn btn-quiet" onClick={onLeave}>
        {TEXT.online.room.leave}
      </button>
    </div>
  )
}

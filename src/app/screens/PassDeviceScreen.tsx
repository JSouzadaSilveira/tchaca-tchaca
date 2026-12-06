// Tela de passar o aparelho. Enquanto ela está na tela ninguém vê carta: só
// o placar, quem pega o aparelho e as últimas jogadas, que são públicas.
import { TEXT } from '../../i18n/pt-BR'
import { EventList } from '../components/EventLog'
import { Scoreboard } from '../components/Scoreboard'
import { useGame } from '../game-context'
import { playerName } from '../players'

export function PassDeviceScreen() {
  const { table, takeDevice, revealResult } = useGame()

  const actorName = table.actorId ? playerName(table.players, table.actorId) : null
  const callerName = table.tchaca ? playerName(table.players, table.tchaca.callerId) : null
  const look = table.phase === 'setup' ? table.look : null
  const finished = table.phase === 'round-over' || table.phase === 'game-over'

  let title: string
  let hint: string
  if (look) {
    title = TEXT.pass.lookTitle
    hint = TEXT.pass.lookWho
  } else if (actorName) {
    title = TEXT.pass.handOver(actorName)
    hint = TEXT.pass.turnHint(actorName)
  } else if (table.phase === 'game-over') {
    title = TEXT.pass.gameOver
    hint = TEXT.pass.gameOverHint
  } else {
    title = TEXT.pass.roundOver(table.round)
    hint = TEXT.pass.roundOverHint
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col items-center justify-center gap-5 px-4 py-8 text-center">
      {look && (
        <p className="text-sm font-bold tracking-wide text-gold uppercase">
          {TEXT.pass.lookTitle}
          <span className="font-semibold text-cream-muted normal-case">
            {' '}
            ·{' '}
            {TEXT.pass.lookProgress(
              table.players.length - look.pendingIds.length,
              table.players.length,
            )}
          </span>
        </p>
      )}
      <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{title}</h1>
      <p className="text-lg text-cream-muted">{hint}</p>

      {callerName && !finished && (
        <p className="chip chip-danger rounded-xl px-4 py-2 font-semibold">{TEXT.pass.finalLap(callerName)}</p>
      )}

      {/* Na olhada inicial todos olham ao mesmo tempo: qualquer um que ainda
          não concluiu pode pegar o aparelho e ver as próprias cartas. */}
      {look ? (
        <div className="flex w-full flex-col items-center gap-2">
          {look.pendingIds.map((pendingId) => {
            const name = playerName(table.players, pendingId)
            return (
              <button
                key={pendingId}
                type="button"
                className="btn btn-primary w-full max-w-60 text-lg"
                onClick={() => takeDevice(pendingId)}
              >
                {TEXT.pass.confirm(name)}
              </button>
            )
          })}
        </div>
      ) : (
        <button
          type="button"
          className="btn btn-primary px-8 text-xl"
          onClick={() => (actorName && table.actorId ? takeDevice(table.actorId) : revealResult())}
        >
          {actorName ? TEXT.pass.confirm(actorName) : TEXT.pass.reveal}
        </button>
      )}

      <section className="panel w-full text-left" aria-label={TEXT.pass.recent}>
        <h2 className="mb-2 text-sm font-semibold tracking-wide text-card-ink/70 uppercase">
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

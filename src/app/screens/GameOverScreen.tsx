// Resultado final da partida: a última rodada, a classificação e o vencedor.
import { TEXT } from '../../i18n/pt-BR'
import { RoundResultList } from '../components/RoundResultList'
import { useGame } from '../game-context'
import { playerName } from '../players'

interface GameOverScreenProps {
  onRestart: () => void
}

export function GameOverScreen({ onRestart }: GameOverScreenProps) {
  const { table } = useGame()
  const winner = table.winnerIds[0] ? playerName(table.players, table.winnerIds[0]) : null
  // Vencedor garantido no topo; entre os demais, a menor pontuação vence e o
  // empate resolve pela ordem da mesa (o sort é estável).
  const standings = [...table.players].sort((first, second) => {
    const firstWon = table.winnerIds.includes(first.id)
    const secondWon = table.winnerIds.includes(second.id)
    if (firstWon !== secondWon) return firstWon ? -1 : 1
    return first.score - second.score
  })
  const lastRound = table.roundResult

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-5 px-4 py-8">
      <header className="text-center">
        <h1 className="font-display text-3xl font-extrabold sm:text-4xl">{TEXT.gameOver.title}</h1>
        {winner && (
          <p className="font-display mt-2 text-2xl font-bold text-gold">
            {TEXT.gameOver.wins(winner)}
          </p>
        )}
      </header>

      {/* A última rodada decide a partida, então as mãos dela aparecem aqui também. */}
      {lastRound && (
        <section className="flex flex-col gap-3" aria-label={TEXT.gameOver.lastRound}>
          <h2 className="text-center text-lg font-bold">{TEXT.gameOver.lastRound}</h2>
          <RoundResultList rows={lastRound.rows} />
        </section>
      )}

      <section className="flex flex-col gap-2" aria-label={TEXT.gameOver.standings}>
        <h2 className="text-center text-lg font-bold">{TEXT.gameOver.standings}</h2>
        <ol className="panel flex flex-col gap-2">
          {standings.map((player, index) => {
            const won = table.winnerIds.includes(player.id)
            return (
              <li
                key={player.id}
                className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 ${won ? 'sticker bg-gold font-bold text-card-ink' : ''}`}
              >
                <span className="flex items-center gap-2">
                  {index + 1}. {player.name}
                  {won && (
                    <span className="rounded bg-card-ink/15 px-1.5 py-0.5 text-[11px] font-bold uppercase">
                      {TEXT.gameOver.badge}
                    </span>
                  )}
                </span>
                <span className="tabular-nums">{TEXT.summary.points(player.score)}</span>
              </li>
            )
          })}
        </ol>
      </section>

      <button type="button" className="btn btn-primary" onClick={onRestart}>
        {TEXT.gameOver.again}
      </button>
    </div>
  )
}

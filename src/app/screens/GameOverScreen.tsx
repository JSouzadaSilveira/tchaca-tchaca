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
  const standings = [...table.players].sort((first, second) => first.score - second.score)
  const lastRound = table.roundResult

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-5 px-4 py-8">
      <header className="text-center">
        <h1 className="text-3xl font-extrabold sm:text-4xl">{TEXT.gameOver.title}</h1>
        {winner && <p className="mt-2 text-2xl font-bold text-gold">{TEXT.gameOver.wins(winner)}</p>}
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
          {standings.map((player, index) => (
            <li
              key={player.id}
              className={`flex items-center justify-between rounded-xl px-3 py-2 ${index === 0 ? 'bg-gold font-bold text-card-ink' : ''}`}
            >
              <span>
                {index + 1}. {player.name}
              </span>
              <span className="tabular-nums">{TEXT.summary.points(player.score)}</span>
            </li>
          ))}
        </ol>
      </section>

      <button type="button" className="btn btn-primary" onClick={onRestart}>
        {TEXT.gameOver.again}
      </button>
    </div>
  )
}

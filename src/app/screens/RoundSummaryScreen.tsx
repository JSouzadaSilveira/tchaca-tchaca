// Resultado da rodada. Todas as mãos são reveladas aqui, então qualquer um pode ver.
import { TEXT } from '../../i18n/pt-BR'
import { RoundResultList } from '../components/RoundResultList'
import { useGame } from '../game-context'
import { playerName } from '../players'

export function RoundSummaryScreen() {
  const { table, send } = useGame()
  const result = table.roundResult
  if (!result) return null

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 px-4 py-6">
      <header className="text-center">
        <h1 className="font-display text-3xl font-extrabold">{TEXT.summary.title(result.round)}</h1>
        <p className="mt-1 text-cream-muted">
          {TEXT.summary.caller(playerName(table.players, result.callerId))}
        </p>
      </header>

      {result.tiebreak && (
        <p role="status" className="chip chip-gold w-full justify-center rounded-xl px-4 py-3 font-semibold">
          {TEXT.summary.tiebreak}
        </p>
      )}

      <RoundResultList rows={result.rows} />

      <button type="button" className="btn btn-primary" onClick={() => send({ type: 'next-round' })}>
        {TEXT.summary.next}
      </button>
    </div>
  )
}

// Tabela jogadores × rodadas, alimentada pelo histórico do motor — que não
// tem cartas de propósito, então esta tabela é pública de ponta a ponta.
import type { RoundRecord, ViewPlayer } from '../../engine'
import { TEXT, deltaLabel } from '../../i18n/pt-BR'

interface ScoreHistoryTableProps {
  history: readonly RoundRecord[]
  players: readonly ViewPlayer[]
}

export function ScoreHistoryTable({ history, players }: ScoreHistoryTableProps) {
  if (history.length === 0) {
    return <p className="text-sm text-card-ink/70">{TEXT.scoreboard.historyEmpty}</p>
  }

  return (
    // Rolagem horizontal quando os nomes apertam, em vez de esmagar a tabela.
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm tabular-nums">
        <caption className="sr-only">{TEXT.scoreboard.historyTitle}</caption>
        <thead>
          <tr>
            <th scope="col" aria-label={TEXT.scoreboard.historyRound(history.length)} />
            {players.map((player) => (
              <th key={player.id} scope="col" className="px-2 py-1 text-right font-semibold">
                {player.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {history.map((record) => (
            <tr key={record.round} className="border-t border-card-ink/15">
              <th scope="row" className="py-1 pr-2 text-left text-xs font-semibold text-card-ink/70">
                {TEXT.scoreboard.historyRound(record.round)}
              </th>
              {players.map((player) => {
                const row = record.rows.find((entry) => entry.playerId === player.id)
                return (
                  <td key={player.id} className="px-2 py-1 text-right text-card-ink/70">
                    {row ? deltaLabel(row) : '—'}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-card-ink/25 font-bold">
            <th scope="row" className="py-1 pr-2 text-left text-xs text-card-ink/70">
              {TEXT.scoreboard.historyTotal}
            </th>
            {players.map((player) => (
              <td key={player.id} className="px-2 py-1 text-right">
                {player.score}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

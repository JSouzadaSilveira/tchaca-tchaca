// Placar de todos os jogadores. É público, então aparece em toda tela.
// Além do total acumulado, mostra o que cada um ganhou na rodada que acabou
// (quando há resultado) e, uma vez por placar, quanto falta para o limite.
import { TEXT, deltaLabel } from '../../i18n/pt-BR'
import { useGame } from '../game-context'
import { playerName } from '../players'

export function Scoreboard() {
  const { table } = useGame()
  const callerId = table.tchaca?.callerId
  // Delta da rodada que acabou: só existe enquanto o resultado está na mesa.
  const lastRound = new Map(
    (table.roundResult?.rows ?? []).map((row) => [row.playerId, row]),
  )
  // A liderança é a menor soma: é dela que medimos a distância ao limite.
  const lowest = Math.min(...table.players.map((player) => player.score))
  const missing = Math.max(table.scoreLimit - lowest, 0)
  const winnerName =
    table.phase === 'game-over' && table.winnerIds[0]
      ? playerName(table.players, table.winnerIds[0])
      : null

  return (
    <div className="flex flex-col gap-1">
      {/* Quebra em linhas quando não cabe, em vez de mostrar barra de rolagem. */}
      <ol className="flex flex-wrap gap-2" aria-label={TEXT.table.standings}>
        {table.players.map((player) => {
          const delta = lastRound.get(player.id)
          return (
            <li
              key={player.id}
              className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 ring ${player.isActor ? 'turn-pulse bg-gold text-card-ink ring-gold' : 'bg-felt-deep/60 text-cream ring-white/10'}`}
            >
              <span className="text-sm font-semibold">{player.name}</span>
              <span className="text-lg font-bold tabular-nums">{player.score}</span>
              {delta && (
                <span
                  className={`delta-rise rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${delta.outcome === 'zero' ? 'bg-white/15 text-cream' : 'bg-gold/20 text-gold'}`}
                >
                  {deltaLabel(delta)}
                </span>
              )}
              {callerId === player.id && (
                <span className="font-display rounded bg-danger px-1.5 py-0.5 text-[11px] font-bold uppercase text-cream">
                  {TEXT.scoreboard.callerBadge}
                </span>
              )}
            </li>
          )
        })}
      </ol>
      {/* Uma linha por placar: o jogo está perto de acabar, ou acabou. */}
      <p className="text-xs text-cream-muted" aria-live="polite">
        {winnerName
          ? TEXT.gameOver.wins(winnerName)
          : TEXT.scoreboard.toLimit(missing, table.scoreLimit)}
      </p>
    </div>
  )
}

// Placar em formato leaderboard: quem tem MENOS pontos vem primeiro (menor
// soma é a vitória no tchaca-tchaca). Além do total, mostra o que cada um
// ganhou na rodada que acabou e, uma vez por placar, quanto falta ao limite.
// Empate resolve pela ordem da mesa (o sort é estável).
import { TEXT } from '../../i18n/pt-BR'
import { useGame } from '../game-context'
import { playerName } from '../players'
import { deltaLabel } from '../../i18n/pt-BR'

export function Scoreboard() {
  const { table } = useGame()
  const callerId = table.tchaca?.callerId
  // Leaderboard: menor pontuação em primeiro.
  const ranked = [...table.players].sort((first, second) => first.score - second.score)
  // Delta da rodada que acabou: só existe enquanto o resultado está na mesa.
  const lastRound = new Map(
    (table.roundResult?.rows ?? []).map((row) => [row.playerId, row]),
  )
  const lowest = Math.min(...table.players.map((player) => player.score))
  const missing = Math.max(table.scoreLimit - lowest, 0)
  const winnerName =
    table.phase === 'game-over' && table.winnerIds[0]
      ? playerName(table.players, table.winnerIds[0])
      : null

  return (
    <div className="flex flex-col gap-2">
      <ol className="flex flex-col gap-2" aria-label={TEXT.table.standings}>
        {ranked.map((player, index) => {
          const delta = lastRound.get(player.id)
          return (
            <li
              key={player.id}
              className={`sticker flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-card-ink ${player.isActor ? 'turn-pulse bg-gold' : 'bg-white'}`}
            >
              {/* A posição do leaderboard: ouro para quem abre. */}
              <span
                className={`w-7 shrink-0 text-center font-display text-sm font-black ${index === 0 ? 'text-gold-dark' : 'text-card-ink/50'}`}
              >
                {TEXT.scoreboard.rank(index + 1)}
              </span>
              <span className="truncate text-sm font-semibold">{player.name}</span>
              <span className="text-lg font-bold tabular-nums">{player.score}</span>
              {delta && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${delta.outcome === 'zero' ? 'bg-card-ink/10 text-card-ink' : 'bg-gold text-card-ink'}`}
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
      <p className="text-xs opacity-75" aria-live="polite">
        {winnerName
          ? TEXT.gameOver.wins(winnerName)
          : TEXT.scoreboard.toLimit(missing, table.scoreLimit)}
      </p>
    </div>
  )
}

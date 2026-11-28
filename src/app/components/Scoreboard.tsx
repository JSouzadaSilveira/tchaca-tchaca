// Placar de todos os jogadores. É público, então aparece em toda tela.
import { TEXT } from '../../i18n/pt-BR'
import { useGame } from '../game-context'

export function Scoreboard() {
  const { table } = useGame()
  const callerId = table.tchaca?.callerId

  return (
    // Quebra em linhas quando não cabe, em vez de mostrar barra de rolagem.
    <ol className="flex flex-wrap gap-2" aria-label={TEXT.table.standings}>
      {table.players.map((player) => (
        <li
          key={player.id}
          className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 ring ${player.isActor ? 'bg-gold text-card-ink ring-gold' : 'bg-felt-deep/60 text-cream ring-white/10'}`}
        >
          <span className="text-sm font-semibold">{player.name}</span>
          <span className="text-lg font-bold tabular-nums">{player.score}</span>
          {callerId === player.id && (
            <span className="rounded bg-danger px-1.5 py-0.5 text-[11px] font-bold uppercase text-cream">
              tchaca
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

// Histórico das jogadas. Como no mesmo aparelho ninguém vê a vez dos outros,
// é por aqui que a mesa acompanha o que aconteceu. Só usa informação pública.
import type { PublicEvent } from '../../engine'
import { TEXT, describeEvents } from '../../i18n/pt-BR'
import { useGame } from '../game-context'
import { playerName } from '../players'

interface EventListProps {
  events: readonly PublicEvent[]
  players: readonly { id: string; name: string }[]
  /** Quantas jogadas mais recentes mostrar. */
  limit: number
}

export function EventList({ events, players, limit }: EventListProps) {
  const lines = describeEvents(events, (playerId) => playerName(players, playerId))
  if (lines.length === 0) {
    return <p className="text-sm text-cream-muted">{TEXT.pass.nothingYet}</p>
  }

  // Mais recente primeiro.
  const recent = lines.slice(-limit).reverse()
  return (
    <ol className="space-y-1 text-sm text-cream-muted">
      {recent.map((line, index) => (
        <li key={lines.length - index}>{line}</li>
      ))}
    </ol>
  )
}

export function EventLog({ limit = 8 }: { limit?: number }) {
  const { table } = useGame()
  return (
    <details className="panel">
      <summary className="cursor-pointer text-sm font-semibold text-cream">
        {TEXT.log.title}
      </summary>
      <div className="mt-2">
        <EventList events={table.log} players={table.players} limit={limit} />
      </div>
    </details>
  )
}

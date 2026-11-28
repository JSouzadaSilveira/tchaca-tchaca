// Os outros jogadores da mesa. Aparecem só com nome e os versos das cartas.
import { HAND_SIZE } from '../../engine'
import { TEXT } from '../../i18n/pt-BR'
import { CardBack } from './Card'

const SLOTS = Array.from({ length: HAND_SIZE }, (_, index) => index)

interface OpponentsProps {
  /** Jogadores na ordem da mesa, cada um com id e nome. */
  players: readonly { id: string; name: string }[]
  meId: string
}

export function Opponents({ players, meId }: OpponentsProps) {
  const opponents = players.filter((player) => player.id !== meId)
  if (opponents.length === 0) return null

  return (
    <ul className="flex flex-wrap justify-center gap-2" aria-label={TEXT.table.opponents}>
      {opponents.map((player) => (
        <li
          key={player.id}
          className="flex items-center gap-2 rounded-xl bg-felt-deep/60 px-3 py-2 ring ring-white/10"
        >
          <span className="text-sm font-semibold">{player.name}</span>
          <span className="flex gap-1">
            {SLOTS.map((slot) => (
              <CardBack key={slot} className="w-4" />
            ))}
          </span>
        </li>
      ))}
    </ul>
  )
}

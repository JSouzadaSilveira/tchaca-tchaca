// Os outros jogadores da mesa. Aparecem com nome e o mostrador de quantas
// cartas cada um já viu (verde para vistas, vermelho para viradas para baixo).
//
// Em telas largas (xl+) os chips formam um arco sobre o feltro: cada um se
// desloca por `transform`, calculado em render pela posição relativa ao
// centro — sem rotação e sem position:absolute, então a altura do fluxo nunca
// fecha errado. Abaixo de xl nenhum deslocamento existe: os chips continuam
// na fileira com quebra, como sempre.
import type { CSSProperties } from 'react'
import { HAND_SIZE, type ViewPlayer } from '../../engine'
import { TEXT } from '../../i18n/pt-BR'
import { CardBack, CardSeen } from './Card'

const SLOTS = Array.from({ length: HAND_SIZE }, (_, index) => index)

/** Amplitude do arco: o deslocamento horizontal por posição e o vertical por quadrado. */
const ARC_X = 26
const ARC_Y = 10
/** Teto do plano: com a mesa cheia (5 adversários) em 1280 px o arco aperta. */
const ARC_SPREAD_MAX_OPPONENTS = 4
const ARC_SPREAD_TIGHT = 0.5

interface OpponentsProps {
  /** Jogadores na ordem da mesa, cada um com id, nome e quantas cartas já viu. */
  players: readonly Pick<ViewPlayer, 'id' | 'name' | 'knownCount'>[]
  meId: string
}

export function Opponents({ players, meId }: OpponentsProps) {
  const opponents = players.filter((player) => player.id !== meId)
  if (opponents.length === 0) return null

  const last = opponents.length - 1
  const spread = opponents.length > ARC_SPREAD_MAX_OPPONENTS ? ARC_SPREAD_TIGHT : 1

  return (
    <ul className="flex flex-wrap justify-center gap-2" aria-label={TEXT.table.opponents}>
      {opponents.map((player, index) => {
        // Distância ao centro da fileira: 0 no meio, cresce para as pontas.
        const fromCenter = last === 0 ? 0 : index - last / 2
        const style = {
          '--arc-x': `${Math.round(fromCenter * ARC_X * spread)}px`,
          '--arc-y': `${Math.round(fromCenter * fromCenter * ARC_Y * spread)}px`,
        } as CSSProperties
        return (
          <li
            key={player.id}
            style={style}
            className="sticker flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-card-ink transition-transform duration-300 xl:translate-x-[var(--arc-x)] xl:translate-y-[var(--arc-y)]"
          >
            <span className="text-sm font-semibold">{player.name}</span>
            <span
              className="flex gap-1"
              role="img"
              aria-label={TEXT.table.opponentSeen(player.knownCount, HAND_SIZE)}
              title={TEXT.table.opponentSeen(player.knownCount, HAND_SIZE)}
            >
              {SLOTS.map((slot) =>
                slot < player.knownCount ? (
                  <CardSeen key={slot} className="w-4" />
                ) : (
                  <CardBack key={slot} className="w-4" />
                ),
              )}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

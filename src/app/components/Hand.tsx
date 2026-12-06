// A mão do jogador com o aparelho, em grade 2×2.
import type { ViewSlot } from '../../engine'
import { TEXT, cardName } from '../../i18n/pt-BR'
import { CardBack, CardFace } from './Card'

/** `none`: as cartas não são clicáveis. `any`: qualquer carta pode ser escolhida. `hidden`: só as viradas para baixo. */
export type SelectionMode = 'none' | 'any' | 'hidden'

interface HandProps {
  hand: ViewSlot[]
  mode: SelectionMode
  onSelect: (slot: number) => void
}

export function Hand({ hand, mode, onSelect }: HandProps) {
  return (
    // Largura máxima para as cartas não ficarem gigantes em tela larga —
    // mas em xl a mesa tem espaço de sobra: pode crescer um pouco de novo.
    <div
      className="mx-auto grid w-full max-w-[400px] grid-cols-2 gap-3 lg:max-w-[340px] xl:max-w-[400px]"
      role="group"
      aria-label={TEXT.table.yourHand}
    >
      {hand.map((slot, index) => {
        const known = slot.kind === 'known'
        const selectable = mode === 'any' || (mode === 'hidden' && !known)
        // O rótulo diz a posição, porque é assim que a mesa se refere a cada carta.
        const label = known
          ? `${cardName(slot.card)}, ${TEXT.table.position(index)}`
          : TEXT.table.hiddenCard(index)

        if (!selectable) {
          return known ? (
            <CardFace key={index} card={slot.card} className="w-full" />
          ) : (
            <CardBack key={index} className="w-full" />
          )
        }

        return (
          <button
            key={index}
            type="button"
            onClick={() => onSelect(index)}
            aria-label={`${label} ${TEXT.table.tapToChoose}`}
            className="w-full cursor-pointer rounded-lg transition duration-150 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold active:scale-95"
          >
            {known ? <CardFace card={slot.card} /> : <CardBack />}
          </button>
        )
      })}
    </div>
  )
}

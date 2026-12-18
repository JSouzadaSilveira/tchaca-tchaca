// A mão do jogador com o aparelho, em grade 2×2.
import { useEffect, useState } from 'react'
import type { ViewSlot } from '../../engine'
import { TEXT, cardName } from '../../i18n/pt-BR'
import { CardBack, CardFace, FlipReveal, FLIP_TOTAL_MS } from './Card'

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
      {hand.map((slot, index) => (
        <HandCard key={index} slot={slot} index={index} mode={mode} onSelect={onSelect} />
      ))}
    </div>
  )
}

interface HandCardProps {
  slot: ViewSlot
  index: number
  mode: SelectionMode
  onSelect: (slot: number) => void
}

/**
 * Uma carta da mão. A transição oculta → conhecida (espiada na olhada inicial
 * ou no turno, ou carta que pousou na troca) toca a virada cartoon uma vez e
 * depois assenta na carta parada. Carta já conhecida na montagem não vira:
 * o componente remonta a cada mudança de fase e a revelação não se repete.
 */
function HandCard({ slot, index, mode, onSelect }: HandCardProps) {
  const known = slot.kind === 'known'
  const [revealing, setRevealing] = useState(false)
  // O anterior estado known vive no próprio estado: mudou, o ajuste acontece
  // no render — o padrão do React para derivar estado de props mudadas, sem
  // efeito em cascata. O mesmo gatilho da explosão do tchaca.
  const [wasKnown, setWasKnown] = useState(known)
  if (known !== wasKnown) {
    setWasKnown(known)
    if (known && !wasKnown) setRevealing(true)
  }

  // A virada dura 650ms, mas a estrela cauda mais: só depois do pop inteiro
  // (FLIP_TOTAL_MS) a cena do flip dá lugar à carta parada.
  useEffect(() => {
    if (!revealing) return
    const timer = setTimeout(() => setRevealing(false), FLIP_TOTAL_MS)
    return () => clearTimeout(timer)
  }, [revealing])

  const selectable = mode === 'any' || (mode === 'hidden' && !known)
  // O rótulo diz a posição, porque é assim que a mesa se refere a cada carta.
  const label = known
    ? `${cardName(slot.card)}, ${TEXT.table.position(index)}`
    : TEXT.table.hiddenCard(index)

  // Durante a virada a carta toma o próprio lugar na grade — clicável ou não,
  // igual ao que viria depois: a jogada já foi aceita, a cena é só de gala.
  if (revealing && known) {
    return <FlipReveal card={slot.card} />
  }

  if (!selectable) {
    return known ? (
      <CardFace card={slot.card} className="w-full" />
    ) : (
      <CardBack className="w-full" />
    )
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(index)}
      aria-label={`${label} ${TEXT.table.tapToChoose}`}
      className="w-full cursor-pointer rounded-lg transition duration-150 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold active:scale-95"
    >
      {known ? <CardFace card={slot.card} /> : <CardBack />}
    </button>
  )
}

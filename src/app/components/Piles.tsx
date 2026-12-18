// Monte, descarte e a carta virada da ação 1, no centro da mesa. Monte e
// descarte são jogadas: quando o callback vem preenchido, clicar neles joga.
import type { ReactNode } from 'react'
import type { Card } from '../../engine'
import { TEXT, cardName } from '../../i18n/pt-BR'
import { CardBack, FlipReveal } from './Card'

interface PilesProps {
  drawCount: number
  discardTop: Card | null
  discardCount: number
  /** A carta virada, na visão de quem está olhando: null para quem não virou. */
  flipped: Card | null
  /** True quando alguém virou e este jogador não é quem virou: mostra o lugar, sem a carta. */
  flippedHidden?: boolean
  /** Comprar do monte; ausente quando a jogada não é legal para quem olha. */
  onDraw?: () => void
  /** Pegar o topo do descarte (abre a escolha da carta a trocar). */
  onTakeDiscard?: () => void
}

export function Piles({
  drawCount,
  discardTop,
  discardCount,
  flipped,
  flippedHidden,
  onDraw,
  onTakeDiscard,
}: PilesProps) {
  return (
    <div className="flex flex-wrap items-end justify-center gap-4 sm:gap-8">
      <Pile
        label={TEXT.table.drawPile}
        note={TEXT.table.cardCount(drawCount)}
        onClick={onDraw}
        ariaLabel={`${TEXT.table.drawPile}: ${TEXT.table.flip}. ${TEXT.table.tapToChoose}`}
      >
        <CardBack className="w-20 sm:w-24 lg:w-32 xl:w-40 2xl:w-48" />
      </Pile>
      <Pile
        label={TEXT.table.discardPile}
        // O nome por extenso dá para ler mesmo quando a carta é pequena.
        note={discardTop ? TEXT.table.discardTop(discardTop, discardCount) : TEXT.table.emptyDiscard}
        onClick={discardTop ? onTakeDiscard : undefined}
        ariaLabel={
          discardTop
            ? `${TEXT.table.discardPile}: ${TEXT.table.takeDiscard} — ${cardName(discardTop)}. ${TEXT.table.tapToChoose}`
            : undefined
        }
      >
        {discardTop ? (
          // A key por carta é o gatilho: trocou o topo do descarte, a carta
          // pousa de face para cima com a virada cartoon.
          <FlipReveal
            key={discardTop.id}
            card={discardTop}
            className="w-20 sm:w-24 lg:w-32 xl:w-40 2xl:w-48"
          />
        ) : (
          <div className="aspect-5/7 w-20 rounded-lg border-2 border-dashed border-card-ink/30 sm:w-24 lg:w-32 xl:w-40 2xl:w-48" />
        )}
      </Pile>
      {flipped ? (
        <Pile label={TEXT.table.flipped} note={cardName(flipped)}>
          {/* A compra do monte é o momento da revelação: o verso gira para a
              frente com a estrela atrás, e o destaque ouro vai nas faces para
              girar junto. (outline, não ring: o box-shadow do .sticker
              soterrava o ring no CSS compilado.) */}
          <FlipReveal
            key={flipped.id}
            card={flipped}
            faceClassName="outline-4 outline-gold"
            className="w-24 sm:w-28 lg:w-36 xl:w-44 2xl:w-52"
          />
        </Pile>
      ) : (
        flippedHidden && (
          // Quem não virou vê o lugar da carta, não a carta: a compra do
          // monte é privada.
          <Pile label={TEXT.table.flipped} note={TEXT.table.flippedSecret}>
            <CardBack className="w-24 outline-4 outline-gold sm:w-28 lg:w-36 xl:w-44 2xl:w-52" />
          </Pile>
        )
      )}
    </div>
  )
}

function Pile({
  label,
  note,
  onClick,
  ariaLabel,
  children,
}: {
  label: string
  note?: string
  /** Presente só quando a pilha é uma jogada da vez: o clique é a jogada. */
  onClick?: () => void
  ariaLabel?: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      {/* Mesma affordance dos botões de carta da mão (Hand): levanta no
          hover, afunda no toque e contorna no foco de teclado. */}
      {onClick ? (
        <button
          type="button"
          onClick={onClick}
          aria-label={ariaLabel}
          className="cursor-pointer rounded-lg transition duration-150 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gold active:scale-95"
        >
          {children}
        </button>
      ) : (
        children
      )}
      <span className="text-sm font-semibold">{label}</span>
      {note && <span className="max-w-40 text-center text-xs text-card-ink/70">{note}</span>}
    </div>
  )
}

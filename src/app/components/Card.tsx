// Cartas desenhadas com texto e naipe, sem imagens.
import type { HTMLAttributes } from 'react'
import type { Card as CardModel } from '../../engine'
import { RANK_LABEL, SUIT_SYMBOL, cardName, isRedSuit } from '../../i18n/pt-BR'

type CardDivProps = HTMLAttributes<HTMLDivElement>

/**
 * Frente da carta. Só vai para a tela quando a carta pode ser vista, por isso
 * leva o id da carta: os testes conferem que carta escondida nunca chega aqui.
 */
export function CardFace({ card, className = '', ...rest }: CardDivProps & { card: CardModel }) {
  const rank = RANK_LABEL[card.rank]
  const suit = SUIT_SYMBOL[card.suit]
  // O texto é medido em cqw, então a carta escala com o próprio tamanho.
  const corner = 'flex flex-col items-center leading-none'
  // "Valete", "Dama" e "Rei" são palavras: levam letra menor que os números para caber no canto.
  const cornerSize = rank.length > 2 ? 'text-[12cqw]' : 'text-[15cqw]'

  return (
    <div
      data-card-id={card.id}
      role="img"
      aria-label={cardName(card)}
      className={`@container relative flex aspect-5/7 items-center justify-center overflow-hidden sticker rounded-lg bg-card font-bold ${isRedSuit(card.suit) ? 'text-card-red' : 'text-card-ink'} ${className}`}
      {...rest}
    >
      <span className={`absolute top-[6%] left-[7%] ${corner} ${cornerSize}`}>
        {rank}
        <span className="text-[13cqw]">{suit}</span>
      </span>
      <span aria-hidden="true" className="text-[40cqw]">
        {suit}
      </span>
      <span
        aria-hidden="true"
        className={`absolute right-[7%] bottom-[6%] rotate-180 ${corner} ${cornerSize}`}
      >
        {rank}
        <span className="text-[13cqw]">{suit}</span>
      </span>
    </div>
  )
}

/** Verso da carta. Nunca recebe dados da carta que está embaixo. */
export function CardBack({ className = '', ...rest }: CardDivProps) {
  // Borda ink sem o adesivo: a sombra dele destruiria o frame inset do verso.
  return <div aria-hidden="true" className={`card-back aspect-5/7 rounded-lg border-2 border-card-ink ${className}`} {...rest} />
}

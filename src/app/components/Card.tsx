// Face da carta desenhada como num baralho de verdade: índice de canto,
// grade de pips nos números e retrato nas figuras — tudo na voz cartoon do
// jogo (borda ink, sombra dura, letra display).
import type { HTMLAttributes } from 'react'
import type { Card as CardModel, Rank } from '../../engine'
import { RANK_LABEL, SUIT_SYMBOL, cardName, isRedSuit } from '../../i18n/pt-BR'

type CardDivProps = HTMLAttributes<HTMLDivElement>

/**
 * Posições [x, y] em % da carta dos pips de cada número — a grade clássica do
 * baralho. A metade de baixo desenha de cabeça para baixo, como no papel.
 */
const PIP_GRID: Partial<Record<Rank, [number, number][]>> = {
  '2': [[50, 20], [50, 80]],
  '3': [[50, 20], [50, 50], [50, 80]],
  '4': [[28, 20], [72, 20], [28, 80], [72, 80]],
  '5': [[28, 20], [72, 20], [50, 50], [28, 80], [72, 80]],
  '6': [[28, 20], [72, 20], [28, 50], [72, 50], [28, 80], [72, 80]],
  '7': [[28, 20], [72, 20], [50, 35], [28, 50], [72, 50], [28, 80], [72, 80]],
  '8': [[28, 20], [72, 20], [50, 35], [28, 50], [72, 50], [50, 65], [28, 80], [72, 80]],
  '9': [[28, 20], [72, 20], [28, 40], [72, 40], [50, 50], [28, 60], [72, 60], [28, 80], [72, 80]],
  '10': [[28, 20], [72, 20], [28, 40], [72, 40], [50, 30], [50, 70], [28, 60], [72, 60], [28, 80], [72, 80]],
}

/**
 * Índice de canto: letra sobre naipe. Só o "10" tem dois glifos — aperta o
 * tracking para a coluna não engordar; todo rank agora tem tamanho igual.
 */
function Corner({ card }: { card: CardModel }) {
  return (
    <span aria-hidden="true" className="flex flex-col items-center leading-none">
      <span className={`font-display font-black ${card.rank === '10' ? 'text-[13cqw] tracking-[-0.08em]' : 'text-[17cqw]'}`}>
        {RANK_LABEL[card.rank]}
      </span>
      <span className="text-[12cqw]">{SUIT_SYMBOL[card.suit]}</span>
    </span>
  )
}

/** Um pip da grade, centrado no ponto [x, y]; embaixo, de cabeça para baixo. */
function Pip({ x, y, suit }: { x: number; y: number; suit: string }) {
  const upsideDown = y > 50
  return (
    <span
      aria-hidden="true"
      className="absolute text-[17cqw] leading-none"
      style={{
        left: `${x}%`,
        top: `${y}%`,
        transform: `translate(-50%, -50%) rotate(${upsideDown ? 180 : 0}deg)`,
      }}
    >
      {suit}
    </span>
  )
}

/** Retrato das figuras: moldura sticker com a letra display e o naipe. */
function Court({ card, red }: { card: CardModel; red: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`sticker absolute left-1/2 top-1/2 flex w-[48cqw] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-[2cqw] rounded-lg px-[3cqw] py-[5cqw] ${
        red ? 'bg-card-red/10' : 'bg-card-ink/8'
      }`}
    >
      <span className="font-display text-[26cqw] font-black leading-none">{RANK_LABEL[card.rank]}</span>
      <span className="text-[14cqw] leading-none">{SUIT_SYMBOL[card.suit]}</span>
    </span>
  )
}

/**
 * Frente da carta. Só vai para a tela quando a carta pode ser vista, por isso
 * leva o id da carta: os testes conferem que carta escondida nunca chega aqui.
 */
export function CardFace({ card, className = '', ...rest }: CardDivProps & { card: CardModel }) {
  const suit = SUIT_SYMBOL[card.suit]
  const red = isRedSuit(card.suit)
  const pips = PIP_GRID[card.rank]

  return (
    <div
      data-card-id={card.id}
      role="img"
      aria-label={cardName(card)}
      className={`@container relative flex aspect-5/7 items-center justify-center overflow-hidden sticker rounded-lg bg-card font-bold ${red ? 'text-card-red' : 'text-card-ink'} ${className}`}
      {...rest}
    >
      <span className="absolute top-[5%] left-[6%]">
        <Corner card={card} />
      </span>
      <span aria-hidden="true" className="absolute right-[6%] bottom-[5%] rotate-180">
        <Corner card={card} />
      </span>
      {card.rank === 'A' && (
        <span aria-hidden="true" className="text-[42cqw] leading-none">
          {suit}
        </span>
      )}
      {card.rank === 'J' || card.rank === 'Q' || card.rank === 'K' ? (
        <Court card={card} red={red} />
      ) : (
        pips?.map(([x, y], index) => <Pip key={index} x={x} y={y} suit={suit} />)
      )}
    </div>
  )
}

/** Verso da carta. Nunca recebe dados da carta que está embaixo. */
export function CardBack({ className = '', ...rest }: CardDivProps) {
  // Borda ink sem o adesivo: a sombra dele destruiria o frame inset do verso.
  return <div aria-hidden="true" className={`card-back aspect-5/7 rounded-lg border-2 border-card-ink ${className}`} {...rest} />
}

/** Miniatura de carta já vista pelo dono (sem revelar qual é). */
export function CardSeen({ className = '', ...rest }: CardDivProps) {
  return <div aria-hidden="true" className={`card-seen aspect-5/7 rounded-lg border-2 border-card-ink ${className}`} {...rest} />
}

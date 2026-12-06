// Lista do resultado de uma rodada: a mão revelada e os pontos de cada jogador.
import type { RoundRow } from '../../engine'
import { TEXT, cardName } from '../../i18n/pt-BR'
import { CardFace } from './Card'

interface RoundResultListProps {
  rows: readonly RoundRow[]
}

export function RoundResultList({ rows }: RoundResultListProps) {
  return (
    <ol className="flex flex-col gap-3">
      {rows.map((row) => (
        <ResultRow key={row.playerId} row={row} />
      ))}
    </ol>
  )
}

function ResultRow({ row }: { row: RoundRow }) {
  return (
    <li className="panel flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-lg font-bold">{row.name}</span>
        {row.isCaller && (
          <span className="rounded bg-danger px-2 py-0.5 text-xs font-semibold text-cream uppercase">
            {TEXT.summary.callerBadge}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="flex gap-1">
          {row.hand.map((card) => (
            <CardFace key={card.id} card={card} className="w-12 sm:w-16" />
          ))}
        </span>
        <span className="text-sm text-card-ink/70">
          {TEXT.summary.hand}: <strong className="text-card-ink">{TEXT.summary.points(row.points)}</strong>
        </span>
      </div>

      {/* As cartas também em texto, porque as miniaturas são pequenas demais para ler. */}
      <p className="text-sm text-card-ink/70">
        {TEXT.summary.cards}: {row.hand.map(cardName).join(' · ')}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        {row.outcome === 'zero' && (
          <span className="rounded-lg bg-gold px-2 py-0.5 text-sm font-bold text-card-ink">
            {TEXT.summary.zero}
          </span>
        )}
        {row.outcome === 'double' && (
          <span className="rounded-lg bg-danger px-2 py-0.5 text-sm font-bold text-cream">
            {TEXT.summary.double}
          </span>
        )}
        <span className="font-semibold">{TEXT.summary.earned(row.scored)}</span>
        <span className="ml-auto font-bold tabular-nums">{TEXT.summary.total(row.total)}</span>
      </div>
    </li>
  )
}

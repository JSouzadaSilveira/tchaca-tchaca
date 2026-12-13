// Cabeçalho das telas de jogo: atalho para as regras à esquerda, rodada
// centralizada em destaque e placar à direita.
import { TEXT } from '../../i18n/pt-BR'
import { ScoreboardDrawer } from './ScoreboardDrawer'

interface GameHeaderProps {
  round: number
  onOpenRules: () => void
}

export function GameHeader({ round, onOpenRules }: GameHeaderProps) {
  return (
    <header className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
      <div className="flex items-center justify-self-start">
        <button type="button" className="btn btn-ghost px-3 py-1 text-sm" onClick={onOpenRules}>
          {TEXT.setup.rules}
        </button>
      </div>
      <span className="chip chip-paper justify-self-center rounded-full text-sm font-bold">
        {TEXT.table.round(round)}
      </span>
      <div className="flex flex-wrap items-center justify-end justify-self-end gap-2">
        <ScoreboardDrawer inline />
      </div>
    </header>
  )
}

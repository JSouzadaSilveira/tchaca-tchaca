// Cabeçalho comum às telas de jogo: nome do jogo, rodada e atalho para as regras.
import { GAME_NAME, TEXT } from '../../i18n/pt-BR'

interface GameHeaderProps {
  round: number
  onOpenRules: () => void
}

export function GameHeader({ round, onOpenRules }: GameHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-3">
      <h1 className="text-xl font-extrabold tracking-tight">{GAME_NAME}</h1>
      <span className="text-sm font-semibold text-cream-muted">{TEXT.table.round(round)}</span>
      <button type="button" className="btn btn-quiet px-3 py-1 text-sm" onClick={onOpenRules}>
        {TEXT.setup.rules}
      </button>
    </header>
  )
}

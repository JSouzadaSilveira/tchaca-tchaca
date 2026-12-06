// Cabeçalho comum às telas de jogo: nome do jogo, rodada, atalho para as regras
// e — só no mesmo aparelho — a saída da partida em curso.
import { GAME_NAME, TEXT } from '../../i18n/pt-BR'

interface GameHeaderProps {
  round: number
  onOpenRules: () => void
  /** Presente só no modo local: abre a confirmação de encerrar a partida. */
  onExitGame?: () => void
}

export function GameHeader({ round, onOpenRules, onExitGame }: GameHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-3">
      <h1 className="font-display text-xl font-extrabold tracking-tight">{GAME_NAME}</h1>
      <span className="text-sm font-semibold text-cream-muted">{TEXT.table.round(round)}</span>
      <div className="flex items-center gap-1">
        {onExitGame && (
          <button type="button" className="btn btn-quiet px-3 py-1 text-sm" onClick={onExitGame}>
            {TEXT.confirm.endGameTitle}
          </button>
        )}
        <button type="button" className="btn btn-quiet px-3 py-1 text-sm" onClick={onOpenRules}>
          {TEXT.setup.rules}
        </button>
      </div>
    </header>
  )
}

// Cabeçalho comum às telas de jogo: nome do jogo, rodada em destaque, atalho
// para as regras e — só no mesmo aparelho — a saída da partida em curso.
// Nada de quiet aqui: é o topo da tela, tudo tem de ser lível de longe.
import { GAME_NAME, TEXT } from '../../i18n/pt-BR'

interface GameHeaderProps {
  round: number
  onOpenRules: () => void
  /** Presente só no modo local: abre a confirmação de encerrar a partida. */
  onExitGame?: () => void
}

export function GameHeader({ round, onOpenRules, onExitGame }: GameHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-2 sm:gap-3">
      <h1 className="font-display text-xl font-extrabold tracking-tight">{GAME_NAME}</h1>
      {/* A rodada é informação de jogo: badge visível, não texto apagado. */}
      <span className="rounded-full border-2 border-cream/40 bg-white/10 px-3 py-1 text-sm font-bold text-cream">
        {TEXT.table.round(round)}
      </span>
      <div className="flex items-center gap-2">
        {onExitGame && (
          <button type="button" className="btn btn-ghost px-3 py-1 text-sm" onClick={onExitGame}>
            {TEXT.confirm.endGameTitle}
          </button>
        )}
        <button type="button" className="btn btn-ghost px-3 py-1 text-sm" onClick={onOpenRules}>
          {TEXT.setup.rules}
        </button>
      </div>
    </header>
  )
}

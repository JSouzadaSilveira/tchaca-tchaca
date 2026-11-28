// Contexto do jogo no mesmo aparelho. A interface só enxerga o que está aqui:
// a visão filtrada do jogador com o aparelho e a parte pública da mesa.
import { createContext, useContext } from 'react'
import type { Action, PlayerView, PublicView } from '../engine'

export interface GameApi {
  /** A mesa como vê o jogador que está com o aparelho. É null quando ninguém pode ver cartas. */
  view: PlayerView | null
  /** Parte pública da mesa: nunca contém carta escondida. */
  table: PublicView
  /** Manda uma jogada para o motor. */
  send: (action: Action) => void
  /** Confirma que o aparelho está com `playerId`, que passa a ver as próprias cartas. */
  takeDevice: (playerId: string) => void
  /** Abre o resultado da rodada, que todos podem ver. */
  revealResult: () => void
  /** True quando o resultado da rodada atual já pode ser mostrado. */
  resultOpen: boolean
}

export const GameContext = createContext<GameApi | null>(null)

export function useGame(): GameApi {
  const game = useContext(GameContext)
  if (!game) throw new Error('useGame precisa estar dentro de GameProvider.')
  return game
}

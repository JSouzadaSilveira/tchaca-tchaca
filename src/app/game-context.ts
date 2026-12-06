// Contexto do jogo no mesmo aparelho. A interface só enxerga o que está aqui:
// a visão filtrada do jogador com o aparelho e a parte pública da mesa.
import { createContext, useContext } from 'react'
import type { Action, PlayerView, PublicView } from '../engine'
import type { TurnDeadline } from '../protocol/messages'

export interface GameApi {
  /** A mesa como vê o jogador que está com o aparelho. É null quando ninguém pode ver cartas. */
  view: PlayerView | null
  /** Parte pública da mesa: nunca contém carta escondida. */
  table: PublicView
  /** Manda uma jogada para o motor. */
  send: (action: Action) => void
  /**
   * True entre a jogada enviada e a resposta (online: até chegar o próximo
   * estado do servidor). Desabilita os controles para um clique não virar dois.
   * No modo "mesmo aparelho" nem existe: o motor responde na hora.
   */
  busy?: boolean
  /**
   * Prazo do turno, só online (o mesmo aparelho não tem relógio): o do jogador
   * da vez para todos, ou o próprio na olhada inicial. Null fora das fases
   * com vez e em salas sem limite.
   */
  turnDeadline?: TurnDeadline | null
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

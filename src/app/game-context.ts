// Ponte entre a interface e a partida em curso. Online, o OnlineProvider monta
// este contexto em volta das telas com uma GameApi que manda as jogadas pelo
// fio: a interface só enxerga a visão filtrada do jogador da conexão e a parte
// pública da mesa.
import { createContext, useContext } from 'react'
import type { Action, PlayerView, PublicView } from '../engine'
import type { TurnDeadline } from '../protocol/messages'

export interface GameApi {
  /** A mesa como vê o jogador da conexão. É null quando ele não pode ver cartas. */
  view: PlayerView | null
  /** Parte pública da mesa: nunca contém carta escondida. */
  table: PublicView
  /** Manda uma jogada para o motor (pelo servidor, no online). */
  send: (action: Action) => void
  /**
   * True entre a jogada enviada e a chegada do próximo estado do servidor.
   * Desabilita os controles para um clique não virar dois.
   */
  busy?: boolean
  /**
   * Prazo do turno: o do jogador da vez para todos, ou o próprio na olhada
   * inicial. Null fora das fases com vez e em salas sem limite.
   */
  turnDeadline?: TurnDeadline | null
  /** Abre o resultado da rodada, que todos podem ver. */
  revealResult: () => void
  /** True quando o resultado da rodada atual já pode ser mostrado. */
  resultOpen: boolean
}

export const GameContext = createContext<GameApi | null>(null)

export function useGame(): GameApi {
  const game = useContext(GameContext)
  if (!game) throw new Error('useGame precisa estar dentro de um provider de jogo.')
  return game
}

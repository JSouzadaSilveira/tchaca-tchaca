// Contexto do modo online: conexão, sala e a recusa mais recente do servidor.
//
// Fica separado do GameContext de propósito: enquanto não há partida (lobby,
// sala esperando), o GameContext nem é montado — assim nenhum componente de
// mesa consegue ler cartas fora de uma partida de verdade.
import { createContext, useContext } from 'react'
import type {
  ClientMessage,
  ErrorCode,
  GameSync,
  RoomView,
} from '../../protocol/messages'

/** Estado da conexão com o servidor. */
export type Conn = 'connecting' | 'online' | 'offline'

export interface OnlineApi {
  conn: Conn
  /** A sala, do lobby ao fim de jogo; null quando não se está em nenhuma. */
  room: RoomView | null
  /** A partida em andamento: a parte pública e a visão deste cliente. */
  game: GameSync | null
  /** Último motivo de recusa do servidor, para virar mensagem amigável. */
  error: ErrorCode | null
  /**
   * Manda uma mensagem para o servidor. Enquanto o socket está fora, a
   * mensagem fica na fila e sai sozinha na reconexão.
   */
  send: (message: ClientMessage) => void
  /** Sai da sala: avisa o servidor, apaga a sessão local e volta ao lobby. */
  leave: () => void
  /** Anfitrião encerra a sala para todos: idem `leave`, mas acaba com a sala. */
  closeRoom: () => void
  dismissError: () => void
}

export const OnlineContext = createContext<OnlineApi | null>(null)

export function useOnline(): OnlineApi {
  const online = useContext(OnlineContext)
  if (!online) throw new Error('useOnline precisa estar dentro de OnlineProvider.')
  return online
}

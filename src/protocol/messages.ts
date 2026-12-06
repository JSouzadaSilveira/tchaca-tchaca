// Tipos que atravessam a rede. Este módulo é a única fronteira entre cliente e
// servidor: o cliente nunca importa src/server e o servidor nunca importa
// src/app — os dois lados falam só pelo que está aqui, mais as visões do motor
// (PublicView/PlayerView), que o viewFor já garante sem cartas escondidas.
import type { Action, PlayerView, PublicView } from '../engine'

/** Jogador de uma sala, como qualquer cliente pode ver. */
export interface RoomPlayerView {
  id: string
  name: string
  /** False quando perdeu a conexão: o lugar continua dele, pode reconectar. */
  connected: boolean
}

/** A sala por fora: código, anfitrião e quem está nela (no lobby ou em jogo). */
export interface RoomView {
  code: string
  hostId: string
  players: RoomPlayerView[]
}

/** Partida em andamento: a parte pública e a visão de quem recebe a mensagem. */
export interface GameSync {
  table: PublicView
  view: PlayerView
}

/**
 * Mensagens do cliente. O servidor ignora o `playerId` que vem dentro da ação
 * e usa o do lugar da conexão — o cliente não pode jogar no lugar de ninguém.
 */
export type ClientMessage =
  | { type: 'create'; name: string; /** Limite de pontos da partida; 50 se omitido. */ scoreLimit?: number }
  | { type: 'join'; code: string; name: string }
  /** Reconexão: o token (recebido no `joined`) prova quem é o jogador. */
  | { type: 'rejoin'; code: string; playerId: string; token: string }
  | { type: 'leave' }
  /** Anfitrião encerra a sala de vez: todos recebem `room-closed`. */
  | { type: 'close-room' }
  /** Anfitrião abre a partida no lobby, ou pede outra depois do fim de jogo. */
  | { type: 'start' }
  | { type: 'action'; action: Action }

/** Motivos de recusa, todos sem detalhes internos do servidor. */
export const ERROR_CODES = [
  /** Mensagem ilegível ou com campos errados. */
  'invalid-message',
  /** Nome vazio, longo demais ou repetido na sala. */
  'bad-name',
  'name-taken',
  'room-not-found',
  'room-full',
  /** A sala foi destruída no servidor (ex.: reinício do processo). */
  'room-closed',
  /** Entrou com rejoin/join numa sala que já está jogando. */
  'already-started',
  'not-host',
  'not-enough-players',
  /** Token de reconexão que não corresponde a nenhum lugar da sala. */
  'bad-token',
  /** Ação enviada por quem não tem lugar na sala. */
  'not-in-room',
  /** O motor recusou a jogada (RuleError); defensivo, a UI só oferece `legal`. */
  'game-error',
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

/** Mensagens do servidor. Cada conexão recebe a sua própria cópia do `sync`. */
export type ServerMessage =
  /** Resposta a create/join/rejoin: as credenciais do lugar (o token só trafica aqui). */
  | { type: 'joined'; playerId: string; token: string; room: RoomView }
  /** Estado completo da sala e, em jogo, o par público/privado; null no lobby. */
  | { type: 'sync'; room: RoomView; game: GameSync | null }
  | { type: 'error'; code: ErrorCode }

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
  /** Pediu outra partida no fim de jogo; ignorado fora dessa fase. */
  ready: boolean
}

/** A sala por fora: código, anfitrião e quem está nela (no lobby ou em jogo). */
export interface RoomView {
  code: string
  hostId: string
  players: RoomPlayerView[]
  /** Limite de pontos da partida da sala: a regra da casa, visível antes de começar. */
  scoreLimit: number
  /** Tempo por turno da sala, em segundos; 0 é sem limite. */
  turnSeconds: number
}

/**
 * Prazo do relógio do servidor: quem tem de agir e até quando. O cliente ancora
 * o restante uma única vez por sync contra `serverNow` e conta para baixo por
 * conta própria — nunca compara com o próprio relógio, para não sofrer com a
 * diferença de relógio entre as máquinas.
 */
export interface TurnDeadline {
  playerId: string
  /** Instante de expiração, em ms do relógio do servidor. */
  endsAt: number
  /** O agora do servidor quando o sync partiu; base do cálculo do restante. */
  serverNow: number
}

/** Partida em andamento: a parte pública e a visão de quem recebe a mensagem. */
export interface GameSync {
  table: PublicView
  view: PlayerView
  /**
   * Prazo relevante para quem recebe: nos turnos é o do jogador da vez (todos
   * veem o mesmo); na olhada inicial, o próprio de quem ainda está olhando.
   * Null nas fases públicas e quando a sala é sem limite.
   */
  turnDeadline: TurnDeadline | null
}

/**
 * Mensagens do cliente. O servidor ignora o `playerId` que vem dentro da ação
 * e usa o do lugar da conexão — o cliente não pode jogar no lugar de ninguém.
 */
export type ClientMessage =
  | {
      type: 'create'
      name: string
      /** Limite de pontos da partida; 50 se omitido. */
      scoreLimit?: number
      /** Tempo por turno, em segundos; 0 é sem limite; 30 se omitido. */
      turnSeconds?: number
    }
  | { type: 'join'; code: string; name: string }
  /** Reconexão: o token (recebido no `joined`) prova quem é o jogador. */
  | { type: 'rejoin'; code: string; playerId: string; token: string }
  | { type: 'leave' }
  /** Anfitrião encerra a sala de vez: todos recebem `room-closed`. */
  | { type: 'close-room' }
  /** Anfitrião abre a partida no lobby. */
  | { type: 'start' }
  /** Pede outra partida no fim de jogo; quando todos pedirem, o servidor redistribui. */
  | { type: 'ready' }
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

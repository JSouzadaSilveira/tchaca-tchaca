// Tipos do motor. Este arquivo não depende de React nem de DOM.

export type Suit = 'hearts' | 'diamonds' | 'spades' | 'clubs'

export type Rank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K'

export interface Card {
  /** Único entre os dois baralhos, no formato "0-hearts-K". */
  id: string
  suit: Suit
  rank: Rank
}

/** Cartas por jogador em cada rodada. */
export const HAND_SIZE = 4
export const MIN_PLAYERS = 4
export const MAX_PLAYERS = 6
/** Quantas cartas cada jogador olha no início da rodada. */
export const START_PEEKS = 2

/** Uma posição da mão de um jogador. */
export interface HandSlot {
  card: Card
  /** True quando o dono já viu esta carta: olhada do início, espiada ou pública. */
  knownByOwner: boolean
}

export interface PlayerState {
  id: string
  name: string
  hand: HandSlot[]
  /** Placar acumulado da partida. */
  score: number
}

export type Phase =
  | 'setup'
  | 'turn'
  | 'decide'
  | 'turn-end'
  | 'round-over'
  | 'game-over'

/** Pedido de tchaca-tchaca em andamento na rodada. */
export interface TchacaState {
  callerId: string
}

export type RoundOutcome = 'zero' | 'double' | 'normal'

/** Linha do resultado de uma rodada: a mão revelada e os pontos de um jogador. */
export interface RoundRow {
  playerId: string
  name: string
  hand: Card[]
  /** Soma bruta das 4 cartas. */
  points: number
  /** Pontos que entraram no placar: zero, o dobro ou a soma. */
  scored: number
  /** Placar acumulado depois desta rodada. */
  total: number
  outcome: RoundOutcome
  isCaller: boolean
}

export interface RoundResult {
  round: number
  /** Quem pediu tchaca-tchaca. */
  callerId: string
  rows: RoundRow[]
  /** True quando o limite foi atingido mas a liderança empatou: vem mais uma rodada. */
  tiebreak: boolean
}

/**
 * Jogadas públicas. Tudo que está aqui pode ser enviado a qualquer jogador,
 * então nenhum evento pode citar uma carta que só o dono viu.
 */
export type PublicEvent =
  | { type: 'discard-start'; card: Card }
  | { type: 'setup-peek'; playerId: string; slot: number }
  | { type: 'setup-done'; playerId: string }
  | { type: 'flip'; playerId: string; card: Card }
  | { type: 'keep-flipped'; playerId: string; slot: number; discarded: Card }
  | { type: 'discard-flipped'; playerId: string; card: Card }
  | { type: 'peek-announce'; playerId: string }
  | { type: 'peek-discard'; playerId: string; card: Card }
  | { type: 'peek-reveal'; playerId: string; slot: number }
  | {
      type: 'take-discard'
      playerId: string
      slot: number
      taken: Card
      discarded: Card
    }
  | { type: 'tchaca'; playerId: string }
  | { type: 'reshuffle'; drawCount: number }

/**
 * Ações do jogo. Quem joga é sempre o jogador da vez; `playerId` serve para o
 * motor recusar a jogada de quem não está na vez.
 */
export type Action =
  | { type: 'setup-peek'; playerId: string; slot: number }
  | { type: 'setup-done'; playerId: string }
  | { type: 'flip'; playerId: string }
  | { type: 'keep-flipped'; playerId: string; slot: number }
  | { type: 'discard-flipped'; playerId: string }
  | { type: 'peek'; playerId: string; slot: number }
  | { type: 'take-discard'; playerId: string; slot: number }
  | { type: 'end-turn'; playerId: string }
  | { type: 'tchaca'; playerId: string }
  | { type: 'next-round' }

export interface GameConfig {
  players: { id: string; name: string }[]
  /** A partida acaba quando alguém atinge ou passa este total. */
  scoreLimit: number
}

export interface GameState {
  players: PlayerState[]
  scoreLimit: number
  /** Número da rodada, começando em 1. */
  round: number
  phase: Phase
  /** Índice, em `players`, de quem está com a vez: na olhada inicial, quem está olhando; depois, o jogador da vez. */
  actorIndex: number
  /** Índice de quem começa a rodada atual; a próxima rodada começa no jogador seguinte. */
  firstPlayerIndex: number
  /**
   * Ordem da olhada inicial, do primeiro a olhar até o último. Quem começa a
   * rodada olha por último, para jogar logo depois de ver as cartas.
   */
  lookOrder: number[]
  /** Posição, em `lookOrder`, de quem está olhando ou de quem acabou de olhar. */
  lookPosition: number
  /** Monte de compra. O topo é o último elemento. */
  drawPile: Card[]
  /** Descarte. O topo é o último elemento. */
  discardPile: Card[]
  /** Carta virada da ação 1, enquanto o jogador decide se troca ou descarta. */
  flipped: Card | null
  tchaca: TchacaState | null
  /** Olhadas que ainda faltam para quem está olhando na olhada inicial. */
  setupPeeksLeft: number
  /** Histórico das jogadas públicas mais recentes. */
  log: PublicEvent[]
  /** Resultado da rodada, com todas as mãos reveladas. Só existe do fim da rodada em diante. */
  roundResult: RoundResult | null
  /** Vencedor no fim do jogo. A rodada de desempate garante que seja um só. */
  winnerIds: string[]
}

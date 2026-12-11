// Visões da mesa. A interface só pode usar o que está neste arquivo.
import { isPublicPhase, legalActions } from './game'
import type {
  Action,
  Card,
  GameState,
  Phase,
  PublicEvent,
  RoundRecord,
  RoundResult,
  TchacaState,
} from './types'

/** Uma carta da minha mão: ou eu já a vi, ou só sei que existe. */
export type ViewSlot = { kind: 'known'; card: Card } | { kind: 'hidden' }

export interface ViewPlayer {
  id: string
  name: string
  score: number
  /** True para o jogador da vez. Durante a olhada inicial ninguém está na vez. */
  isActor: boolean
  /** Quantas cartas este jogador já viu nesta rodada. */
  knownCount: number
}

/** Como está a olhada inicial, que não é turno: todos olham ao mesmo tempo. */
export interface LookInfo {
  /** Ids de quem ainda não concluiu a própria olhada, na ordem da mesa. */
  pendingIds: string[]
}

/**
 * Parte da mesa que vale para qualquer pessoa. Não contém nenhuma carta
 * escondida, então pode ser enviada a todos os jogadores.
 */
export interface PublicView {
  phase: Phase
  round: number
  scoreLimit: number
  players: ViewPlayer[]
  /** Quem está na vez, ou null quando não há vez (olhada inicial e fases públicas). */
  actorId: string | null
  /** Só existe durante a olhada inicial. */
  look: LookInfo | null
  drawCount: number
  discardTop: Card | null
  discardCount: number
  tchaca: TchacaState | null
  log: PublicEvent[]
  /** Resultado da rodada, com todas as mãos reveladas. Só existe no fim da rodada. */
  roundResult: RoundResult | null
  /** Rodadas já encerradas, sem cartas: o placar por rodada. */
  history: RoundRecord[]
  winnerIds: string[]
}

/** A mesa como um jogador específico pode ver. */
export interface PlayerView extends PublicView {
  /**
   * A carta virada da ação 1: só entra na visão de quem virou. Para os outros
   * é null — a compra do monte é privada; quem descarta a torna pública de
   * novo, no topo do descarte.
   */
  flipped: Card | null
  me: {
    id: string
    name: string
    score: number
    hand: ViewSlot[]
    /** Olhadas que ainda faltam para mim na olhada inicial. */
    setupPeeksLeft: number
    /** True quando eu já concluí a minha olhada inicial. */
    setupDone: boolean
  }
  /** Jogadas que este jogador pode fazer agora. */
  legal: Action[]
}

export function publicView(state: GameState): PublicView {
  const publicPhase = isPublicPhase(state.phase)
  const actor = state.players[state.actorIndex]
  const discardTop = state.discardPile[state.discardPile.length - 1]
  // A olhada inicial não é turno: ninguém aparece como jogador da vez.
  const inTurn =
    state.phase === 'turn' || state.phase === 'decide' || state.phase === 'turn-end'
  const look: LookInfo | null =
    state.phase === 'setup'
      ? {
          pendingIds: state.players
            .map((player, index) => ({ player, done: state.setupDone[index] }))
            .filter((entry) => !entry.done)
            .map((entry) => entry.player.id),
        }
      : null
  return {
    phase: state.phase,
    round: state.round,
    scoreLimit: state.scoreLimit,
    players: state.players.map((player, index) => ({
      id: player.id,
      name: player.name,
      score: player.score,
      isActor: inTurn && index === state.actorIndex,
      knownCount: player.hand.filter((slot) => slot.knownByOwner).length,
    })),
    actorId: publicPhase || state.phase === 'setup' || !actor ? null : actor.id,
    look,
    drawCount: state.drawPile.length,
    discardTop: discardTop ?? null,
    discardCount: state.discardPile.length,
    tchaca: state.tchaca,
    log: state.log,
    roundResult: state.roundResult,
    history: state.history,
    winnerIds: state.winnerIds,
  }
}

/**
 * Monta a visão de um jogador. Cartas que ele não deveria ver nem aparecem no
 * resultado: as dele que estão para baixo viram `{ kind: 'hidden' }` e as dos
 * adversários simplesmente não existem aqui.
 */
export function viewFor(state: GameState, playerId: string): PlayerView {
  const index = state.players.findIndex((candidate) => candidate.id === playerId)
  const player = state.players[index]
  if (!player) {
    throw new Error(`Jogador desconhecido: "${playerId}".`)
  }
  return {
    ...publicView(state),
    // A compra do monte é privada: a carta virada só aparece na visão do
    // próprio ator (durante `decide`, o ator é quem virou).
    flipped: index === state.actorIndex ? state.flipped : null,
    me: {
      id: player.id,
      name: player.name,
      score: player.score,
      hand: player.hand.map((slot) =>
        slot.knownByOwner ? { kind: 'known', card: slot.card } : { kind: 'hidden' },
      ),
      setupPeeksLeft: state.setupPeeksLeft[index] ?? 0,
      setupDone: state.setupDone[index] ?? false,
    },
    legal: legalActions(state, playerId),
  }
}

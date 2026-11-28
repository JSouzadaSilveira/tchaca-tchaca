// Visões da mesa. A interface só pode usar o que está neste arquivo.
import { isPublicPhase, legalActions } from './game'
import type {
  Action,
  Card,
  GameState,
  Phase,
  PublicEvent,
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
}

/** Como está a olhada inicial. */
export interface LookInfo {
  /** Ids de quem já viu as cartas, na ordem da olhada. */
  lookedIds: string[]
  /** Quem está olhando, ou quem acabou de olhar e vai passar o aparelho. */
  currentId: string
  /** Quem olha em seguida, ou null quando o atual é o último. */
  nextId: string | null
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
  /** Quem deve ficar com o aparelho, ou null quando a fase é pública. Na olhada inicial, é quem vai olhar. */
  actorId: string | null
  /** Só existe durante a olhada inicial. */
  look: LookInfo | null
  drawCount: number
  discardTop: Card | null
  discardCount: number
  /** Carta virada da ação 1, à vista de todos. */
  flipped: Card | null
  tchaca: TchacaState | null
  setupPeeksLeft: number
  log: PublicEvent[]
  /** Resultado da rodada, com todas as mãos reveladas. Só existe no fim da rodada. */
  roundResult: RoundResult | null
  winnerIds: string[]
}

/** A mesa como um jogador específico pode ver. */
export interface PlayerView extends PublicView {
  me: {
    id: string
    name: string
    score: number
    hand: ViewSlot[]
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
  const nextLookerIndex = state.lookOrder[state.lookPosition + 1]
  const look: LookInfo | null =
    state.phase === 'setup' && actor
      ? {
          lookedIds: state.lookOrder
            .slice(0, state.lookPosition)
            .map((index) => state.players[index].id),
          currentId: actor.id,
          nextId: nextLookerIndex === undefined ? null : state.players[nextLookerIndex].id,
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
    })),
    actorId: publicPhase || !actor ? null : actor.id,
    look,
    drawCount: state.drawPile.length,
    discardTop: discardTop ?? null,
    discardCount: state.discardPile.length,
    flipped: state.flipped,
    tchaca: state.tchaca,
    setupPeeksLeft: state.setupPeeksLeft,
    log: state.log,
    roundResult: state.roundResult,
    winnerIds: state.winnerIds,
  }
}

/**
 * Monta a visão de um jogador. Cartas que ele não deveria ver nem aparecem no
 * resultado: as dele que estão para baixo viram `{ kind: 'hidden' }` e as dos
 * adversários simplesmente não existem aqui.
 */
export function viewFor(state: GameState, playerId: string): PlayerView {
  const player = state.players.find((candidate) => candidate.id === playerId)
  if (!player) {
    throw new Error(`Jogador desconhecido: "${playerId}".`)
  }
  return {
    ...publicView(state),
    me: {
      id: player.id,
      name: player.name,
      score: player.score,
      hand: player.hand.map((slot) =>
        slot.knownByOwner ? { kind: 'known', card: slot.card } : { kind: 'hidden' },
      ),
    },
    legal: legalActions(state, playerId),
  }
}

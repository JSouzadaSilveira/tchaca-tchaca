// Derivações de view e prazo de uma sala: funções que só leem o estado e
// formatam o que vai para o cliente. Não tocam no estado do store — quem
// guarda as salas é rooms.ts, que as chama com o relógio injetado (`now`).
// O tipo Room vem só como tipo: nenhum import de runtime volta a rooms.ts.
import { publicView, viewFor } from '../engine'
import type { GameSync, RoomView, TurnDeadline } from '../protocol/messages'
import type { Room } from './rooms'

export function roomView(room: Room): RoomView {
  return {
    code: room.code,
    hostId: room.hostId,
    scoreLimit: room.scoreLimit,
    turnSeconds: room.turnSeconds,
    players: room.seats.map((seat) => ({
      id: seat.playerId,
      name: seat.name,
      connected: seat.connected,
      ready: seat.ready,
    })),
  }
}

/**
 * O prazo que este lugar recebe. Nos turnos é um só para todos: o do jogador
 * da vez, que aparece no painel de espera de quem aguarda. Na olhada inicial
 * cada pendente recebe o próprio (todos anclados no mesmo instante) e quem
 * já concluiu não recebe nenhum.
 */
export function deadlineFor(room: Room, playerId: string, now: () => number): TurnDeadline | null {
  const game = room.game
  if (!game || room.turnSeconds === 0 || !room.deadline) return null
  const { playerId: named, endsAt } = room.deadline
  if (named !== null) {
    return { playerId: named, endsAt, serverNow: now() }
  }
  const index = game.players.findIndex((player) => player.id === playerId)
  if (index === -1 || game.setupDone[index]) return null
  return { playerId, endsAt, serverNow: now() }
}

/** A partida como um lugar a vê: parte pública + visão privada dele. */
export function gameSyncOf(room: Room, playerId: string, now: () => number): GameSync | null {
  if (!room.game) return null
  return {
    table: publicView(room.game),
    view: viewFor(room.game, playerId),
    turnDeadline: deadlineFor(room, playerId, now),
  }
}

/**
 * Reancora o prazo da sala no estado atual. A chave muda só quando muda
 * quem precisa agir, então uma ação dentro do mesmo turno não recomeça o
 * relógio — e a olhada inicial inteira corre no instante do começo da rodada.
 */
export function refreshDeadline(room: Room, now: () => number): void {
  const game = room.game
  if (!game || room.turnSeconds === 0) {
    room.deadline = null
    return
  }
  const ms = room.turnSeconds * 1000
  if (game.phase === 'setup') {
    const pending = game.setupDone.some((done) => !done)
    const key = `setup:${game.round}`
    if (!pending) {
      room.deadline = null
    } else if (room.deadline?.key !== key) {
      room.deadline = { key, playerId: null, endsAt: now() + ms }
    }
    return
  }
  const actorId = game.players[game.actorIndex]?.id
  if (!actorId || game.phase === 'round-over' || game.phase === 'game-over') {
    room.deadline = null
    return
  }
  const key = `turn:${game.round}:${actorId}`
  // A chave igual não basta: se o registro aponta para outro jogador (só
  // acontece corrompido), reconstrói com janela nova — recuperação segura.
  if (room.deadline?.key !== key || room.deadline?.playerId !== actorId) {
    room.deadline = { key, playerId: actorId, endsAt: now() + ms }
  }
}

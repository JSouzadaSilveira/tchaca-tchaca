// Verificação das mensagens na fronteira da rede.
//
// A checagem é rasa de propósito: basta o lixo (JSON quebrado, campo ausente,
// tipo trocado) não passar adiante — o motor revalida toda ação em applyAction,
// e as visões profundas vêm montadas pelo viewFor no nosso próprio servidor,
// então um guard completo de PlayerView seria ruído sem proteção real.
import { ERROR_CODES } from './messages'
import type { Action } from '../engine'
import type {
  ClientMessage,
  GameSync,
  RoomPlayerView,
  RoomView,
  ServerMessage,
} from './messages'

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function isAction(value: unknown): value is Action {
  if (!isRecord(value) || !isString(value.type)) return false
  switch (value.type) {
    case 'setup-peek':
    case 'peek':
    case 'take-discard':
    case 'keep-flipped':
      return isString(value.playerId) && typeof value.slot === 'number'
    case 'flip':
    case 'discard-flipped':
    case 'end-turn':
    case 'tchaca':
      return isString(value.playerId)
    case 'next-round':
      return true
    default:
      return false
  }
}

function isRoomPlayer(value: unknown): value is RoomPlayerView {
  if (!isRecord(value)) return false
  const { id, name, connected, ready } = value
  return (
    isString(id) &&
    isString(name) &&
    typeof connected === 'boolean' &&
    typeof ready === 'boolean'
  )
}

export function isRoomView(value: unknown): value is RoomView {
  if (!isRecord(value)) return false
  const { code, hostId, players } = value
  return (
    isString(code) &&
    isString(hostId) &&
    Array.isArray(players) &&
    players.every(isRoomPlayer)
  )
}

function isGameSync(value: unknown): value is GameSync {
  if (!isRecord(value)) return false
  const { table, view } = value
  return isRecord(table) && isRecord(view) && Array.isArray(view.legal)
}

export function isClientMessage(value: unknown): value is ClientMessage {
  if (!isRecord(value) || !isString(value.type)) return false
  switch (value.type) {
    case 'create':
      return (
        isString(value.name) &&
        (value.scoreLimit === undefined || typeof value.scoreLimit === 'number') &&
        (value.turnSeconds === undefined || typeof value.turnSeconds === 'number')
      )
    case 'join':
      return isString(value.code) && isString(value.name)
    case 'rejoin':
      return (
        isString(value.code) && isString(value.playerId) && isString(value.token)
      )
    case 'leave':
    case 'start':
    case 'ready':
    case 'close-room':
      return true
    case 'action':
      return isAction(value.action)
    default:
      return false
  }
}

export function isServerMessage(value: unknown): value is ServerMessage {
  if (!isRecord(value) || !isString(value.type)) return false
  switch (value.type) {
    case 'joined':
      return (
        isString(value.playerId) && isString(value.token) && isRoomView(value.room)
      )
    case 'sync':
      return isRoomView(value.room) && (value.game === null || isGameSync(value.game))
    case 'error':
      return (
        isString(value.code) &&
        (ERROR_CODES as readonly string[]).includes(value.code)
      )
    default:
      return false
  }
}

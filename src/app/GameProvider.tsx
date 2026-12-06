// Guarda o estado do jogo e decide quem pode ver cartas.
//
// No modo "mesmo aparelho" as cartas só aparecem para quem está com o
// aparelho: na olhada inicial, quem ainda tem olhada pendente; nos turnos, o
// jogador da vez. Quem está com o aparelho é guardado em `holderId`; a tela de
// passar o aparelho aparece sempre que quem está com ele não pode agir.
import { useCallback, useMemo, useReducer, useState, type ReactNode } from 'react'
import { applyAction, publicView, viewFor, type Action, type GameState } from '../engine'
import { GameContext, type GameApi } from './game-context'

interface GameProviderProps {
  initialState: GameState
  children: ReactNode
}

function reduce(state: GameState, action: Action): GameState {
  return applyAction(state, action)
}

export function GameProvider({ initialState, children }: GameProviderProps) {
  const [state, dispatch] = useReducer(reduce, initialState)
  const [holderId, setHolderId] = useState<string | null>(null)
  const [revealedRound, setRevealedRound] = useState(0)

  const table = useMemo(() => publicView(state), [state])

  // Em fase pública (fim de rodada ou de jogo) não há jogador da vez.
  const actorId = table.actorId
  const resultOpen = actorId === null && revealedRound === state.round
  // Na olhada inicial todos olham ao mesmo tempo: no mesmo aparelho, a visão
  // é de quem está com ele e ainda tem olhada pendente. Depois, é da vez.
  const holderIndex =
    holderId === null ? -1 : state.players.findIndex((player) => player.id === holderId)
  const canPlay =
    state.phase === 'setup'
      ? holderIndex !== -1 && !state.setupDone[holderIndex]
      : actorId !== null && holderId === actorId
  const view = useMemo(
    () => (canPlay && holderId ? viewFor(state, holderId) : null),
    [state, canPlay, holderId],
  )

  const send = useCallback((action: Action) => dispatch(action), [])
  const takeDevice = useCallback((playerId: string) => setHolderId(playerId), [])
  const revealResult = useCallback(() => setRevealedRound(state.round), [state.round])

  const api = useMemo<GameApi>(
    () => ({ view, table, send, takeDevice, revealResult, resultOpen }),
    [view, table, send, takeDevice, revealResult, resultOpen],
  )

  return <GameContext value={api}>{children}</GameContext>
}

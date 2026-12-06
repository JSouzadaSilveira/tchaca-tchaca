// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { applyAction } from '../../engine'
import type { GameState } from '../../engine'
import {
  actorId as actorIdOf,
  newGame,
} from '../../engine/__tests__/helpers'
import { TEXT } from '../../i18n/pt-BR'
import { beforeRoundEnd, facesOnScreen, handFaceIds, knownTable } from './fixtures'
import {
  gameSyncFor,
  player,
  renderOnline,
  roomOf,
  serverOpen,
  serverPush,
  type FakeSocket,
} from './online-fixtures'

const ROOM = 'ABCD'
const TOKEN = 'token-1'

/** Sala e credenciais para `state`: este cliente é o jogador da vez. */
function enterGame(sockets: FakeSocket[], state: GameState): string {
  const id = actorIdOf(state)
  const room = roomOf(
    ROOM,
    state.players.map((p) => player(p.id, p.name)),
  )
  serverPush(sockets[0], { type: 'joined', playerId: id, token: TOKEN, room })
  serverPush(sockets[0], { type: 'sync', room, game: gameSyncFor(state, id) })
  return id
}

describe('mesa online', () => {
  it('mostra a minha mão e habilita só o que a visão diz que é legal', () => {
    // Sem descarte, pegar do descarte não pode ficar habilitado.
    const state = { ...knownTable(), discardPile: [] }
    const { sockets } = renderOnline()
    serverOpen(sockets[0])
    enterGame(sockets, state)

    // As duas cartas que este jogador já olhou, desenhadas com o id verdadeiro.
    const actor = state.players[state.actorIndex]
    expect(handFaceIds()).toEqual([actor.hand[0].card.id, actor.hand[1].card.id])
    // Nada mais é carta aberta: nem a mão dos outros, nem o monte sem descarte.
    expect(facesOnScreen()).toHaveLength(2)

    expect(screen.getByRole('button', { name: /^Virar carta do monte/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: /^Espiar carta/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: /^Pegar do descarte/ })).toBeDisabled()
  })

  it('uma ação da interface vira mensagem de ação para o servidor', async () => {
    const state = knownTable()
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    const id = enterGame(sockets, state)

    await user.click(screen.getByRole('button', { name: /^Pegar do descarte/ }))
    // A escolha é local: nada sai antes de tocar numa carta.
    expect(sockets[0].sentPayloads()).toEqual([])

    await user.click(
      screen.getByRole('button', { name: /terceira posição.*Toque para escolher/ }),
    )

    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'action', action: { type: 'take-discard', playerId: id, slot: 2 } },
    ])
  })

  it('mudou a vez, a mesa remonta e a escolha pendente some', async () => {
    const state = knownTable()
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    const id = enterGame(sockets, state)

    await user.click(screen.getByRole('button', { name: /^Espiar carta/ }))
    expect(
      screen.getByRole('button', { name: /quarta posição.*Toque para escolher/ }),
    ).toBeInTheDocument()

    // O servidor passa a vez: novo sync, mesa remontada, escolha começa do zero.
    const nextState = { ...state, actorIndex: (state.actorIndex + 1) % state.players.length }
    serverPush(sockets[0], {
      type: 'sync',
      room: roomOf(
        ROOM,
        state.players.map((p) => player(p.id, p.name)),
      ),
      game: gameSyncFor(nextState, id),
    })

    expect(screen.queryByRole('button', { name: TEXT.table.cancel })).toBeNull()
    expect(screen.queryByRole('button', { name: /quarta posição.*Toque para escolher/ })).toBeNull()
    expect(screen.getByText(TEXT.table.yourTurn)).toBeInTheDocument()
  })

  it('no fim da rodada, abrir o resultado e pedir a próxima manda next-round', async () => {
    // beforeRoundEnd deixa o último jogador no fim do turno: falta o end-turn dele.
    const before = beforeRoundEnd()
    const state = applyAction(before, {
      type: 'end-turn',
      playerId: actorIdOf(before),
    })
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    enterGame(sockets, state)

    // O resultado da rodada fica fechado até este cliente abrir.
    expect(screen.getByText(TEXT.pass.reveal)).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: TEXT.summary.title(state.round) })).toBeNull()

    await user.click(screen.getByRole('button', { name: TEXT.pass.reveal }))
    expect(
      screen.getByRole('heading', { name: TEXT.summary.title(state.round) }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: TEXT.summary.next }))

    expect(sockets[0].sentPayloads()).toEqual([{ type: 'action', action: { type: 'next-round' } }])
  })

  it('avisa quando um jogador da mesa desconecta', () => {
    const state = knownTable()
    const meId = actorIdOf(state)
    // Alguém que não seja este cliente: a queda própria é o banner de conexão.
    const off = state.players.find((p) => p.id !== meId) ?? state.players[0]
    const { sockets } = renderOnline()
    serverOpen(sockets[0])

    const room = roomOf(
      ROOM,
      state.players.map((p) => player(p.id, p.name, p.id !== off.id)),
    )
    serverPush(sockets[0], { type: 'joined', playerId: meId, token: TOKEN, room })
    serverPush(sockets[0], { type: 'sync', room, game: gameSyncFor(state, meId) })

    expect(screen.getByText(TEXT.online.status.disconnected(off.name))).toBeInTheDocument()
  })

  it('na olhada inicial, quem espera vê quem olha; quem olha conclui a própria', async () => {
    const state = newGame(4)
    // Quem olha agora é o primeiro da ordem; quem vê a tela é o primeiro da rodada,
    // que olha por último e por isso está esperando.
    const looker = state.players[state.lookOrder[state.lookPosition]]
    const viewer = state.players[state.firstPlayerIndex]
    const room = roomOf(
      ROOM,
      state.players.map((p) => player(p.id, p.name)),
    )
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])

    // Visão de quem espera: painel diz quem olha e nenhuma carta aparece.
    serverPush(sockets[0], { type: 'joined', playerId: viewer.id, token: TOKEN, room })
    serverPush(sockets[0], { type: 'sync', room, game: gameSyncFor(state, viewer.id) })
    expect(screen.getByText(TEXT.online.status.looking(looker.name))).toBeInTheDocument()
    expect(facesOnScreen()).toHaveLength(0)

    // Visão de quem olha: as 2 espiadas saem na hora, sem "passar o aparelho".
    serverPush(sockets[0], { type: 'sync', room, game: gameSyncFor(state, looker.id) })
    expect(screen.queryByRole('button', { name: TEXT.online.look.done })).toBeNull()

    await user.click(
      screen.getByRole('button', { name: /terceira posição.*Toque para escolher/ }),
    )
    await user.click(
      screen.getByRole('button', { name: /primeira posição.*Toque para escolher/ }),
    )
    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'action', action: { type: 'setup-peek', playerId: looker.id, slot: 2 } },
      { type: 'action', action: { type: 'setup-peek', playerId: looker.id, slot: 0 } },
    ])

    // O servidor confirma as olhadas: as cartas aparecem e dá para concluir.
    const peeked = applyAction(
      applyAction(state, { type: 'setup-peek', playerId: looker.id, slot: 2 }),
      { type: 'setup-peek', playerId: looker.id, slot: 0 },
    )
    serverPush(sockets[0], { type: 'sync', room, game: gameSyncFor(peeked, looker.id) })
    expect(handFaceIds()).toEqual([looker.hand[0].card.id, looker.hand[2].card.id])

    await user.click(screen.getByRole('button', { name: TEXT.online.look.done }))
    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'action', action: { type: 'setup-peek', playerId: looker.id, slot: 2 } },
      { type: 'action', action: { type: 'setup-peek', playerId: looker.id, slot: 0 } },
      { type: 'action', action: { type: 'setup-done', playerId: looker.id } },
    ])
  })
})

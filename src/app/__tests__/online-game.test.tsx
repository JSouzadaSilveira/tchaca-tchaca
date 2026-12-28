// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { applyAction } from '../../engine'
import { skipTurn, callTchaca } from '../../engine/__tests__/helpers'
import type { GameState } from '../../engine'
import {
  actorId as actorIdOf,
  newGame,
  openedRound,
  playRound,
} from '../../engine/__tests__/helpers'
import { TEXT, cardName } from '../../i18n/pt-BR'
import { beforeRoundEnd, facesOnScreen, handFaceIds, knownTable } from './online-fixtures'
import {
  deadlineFor,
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

    expect(screen.getByRole('button', { name: /^Comprar carta/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: /^Espiar carta/ })).toBeEnabled()
    // Ação ilegal não vira botão desabilitado: nem aparece.
    expect(screen.queryByRole('button', { name: /^Pegar do descarte/ })).toBeNull()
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

  it('clicar no monte compra a carta, e enquanto a jogada viaja nada mais responde', async () => {
    const state = knownTable()
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    const id = enterGame(sockets, state)

    await user.click(
      screen.getByRole('button', {
        name: `${TEXT.table.drawPile}: ${TEXT.table.flip}. ${TEXT.table.tapToChoose}`,
      }),
    )
    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'action', action: { type: 'flip', playerId: id } },
    ])

    // A jogada está a caminho: as pilhas perdem o clique e a mão não acumula.
    expect(screen.queryByRole('button', { name: new RegExp(`^${TEXT.table.discardPile}:`) })).toBeNull()
    await user.click(
      screen.getByRole('button', { name: /quarta posição.*Toque para escolher/ }),
    )
    expect(sockets[0].sentPayloads()).toHaveLength(1)
  })

  it('clicar na carta do descarte abre a troca, e a carta da mão fecha a jogada', async () => {
    const state = knownTable()
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    const id = enterGame(sockets, state)
    const top = state.discardPile.at(-1)
    if (!top) throw new Error('descarte vazio no fixture')

    await user.click(
      screen.getByRole('button', {
        name: `${TEXT.table.discardPile}: ${TEXT.table.takeDiscard} — ${cardName(top)}. ${TEXT.table.tapToChoose}`,
      }),
    )
    // A escolha é local: nada sai antes de tocar numa carta.
    expect(sockets[0].sentPayloads()).toEqual([])

    await user.click(
      screen.getByRole('button', { name: /terceira posição.*Toque para escolher/ }),
    )
    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'action', action: { type: 'take-discard', playerId: id, slot: 2 } },
    ])
  })

  it('clicar numa carta oculta da própria mão espia direto, sem modo de escolha', async () => {
    const state = knownTable()
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    const id = enterGame(sockets, state)

    await user.click(
      screen.getByRole('button', { name: /quarta posição.*Toque para escolher/ }),
    )
    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'action', action: { type: 'peek', playerId: id, slot: 3 } },
    ])
  })

  it('entre a jogada e o sync, o painel diz que a jogada saiu', async () => {
    const state = knownTable()
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    const id = enterGame(sockets, state)

    await user.click(screen.getByRole('button', { name: /^Pegar do descarte/ }))
    await user.click(
      screen.getByRole('button', { name: /terceira posição.*Toque para escolher/ }),
    )

    // A jogada está a caminho: o aviso aparece enquanto os botões esperam.
    expect(screen.getByRole('status')).toHaveTextContent(TEXT.table.sent)

    // O sync chega e o aviso sai.
    const nextState = applyAction(state, { type: 'take-discard', playerId: id, slot: 2 })
    serverPush(sockets[0], {
      type: 'sync',
      room: roomOf(ROOM, state.players.map((p) => player(p.id, p.name))),
      game: gameSyncFor(nextState, id),
    })
    expect(screen.queryByText(TEXT.table.sent)).toBeNull()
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
    // Quem era o ator agora espera: o painel passa a anunciar a vez do seguinte.
    const nextActor = nextState.players[nextState.actorIndex]
    expect(screen.getByText(TEXT.pass.turnHint(nextActor.name))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Comprar carta/ })).toBeNull()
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

  it('abandonar a partida pede confirmação e manda leave', async () => {
    const state = knownTable()
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    enterGame(sockets, state)

    await user.click(screen.getByRole('button', { name: TEXT.online.room.abandon }))
    // A confirmação é local: nada sai antes do confirmar.
    expect(sockets[0].sentPayloads()).toEqual([])

    await user.click(screen.getByRole('button', { name: TEXT.confirm.abandonConfirm }))
    expect(sockets[0].sentPayloads()).toEqual([{ type: 'leave' }])
    // De volta ao lobby: nem a mesa nem o botão de abandonar ficam na tela.
    expect(screen.queryByRole('button', { name: TEXT.online.room.abandon })).toBeNull()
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

  it('na olhada inicial, cada um olha as próprias cartas contra o relógio e a segunda já conclui', async () => {
    const state = newGame(4)
    const viewer = state.players[0]
    const room = roomOf(
      ROOM,
      state.players.map((p) => player(p.id, p.name)),
    )
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])

    // A olhada é simultânea: o progresso conta os outros e o prazo próprio chega.
    serverPush(sockets[0], { type: 'joined', playerId: viewer.id, token: TOKEN, room })
    serverPush(sockets[0], {
      type: 'sync',
      room,
      game: gameSyncFor(state, viewer.id, deadlineFor(viewer.id)),
    })
    expect(screen.getByText(TEXT.pass.lookProgress(0, 4))).toBeInTheDocument()
    expect(screen.getByText(TEXT.table.timeLeft(30))).toBeInTheDocument()
    // Nada da própria mão está aberto antes das espiadas.
    expect(handFaceIds()).toEqual([])

    await user.click(
      screen.getByRole('button', { name: /terceira posição.*Toque para escolher/ }),
    )
    await user.click(
      screen.getByRole('button', { name: /primeira posição.*Toque para escolher/ }),
    )
    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'action', action: { type: 'setup-peek', playerId: viewer.id, slot: 2 } },
      { type: 'action', action: { type: 'setup-peek', playerId: viewer.id, slot: 0 } },
    ])

    // O servidor confirma a primeira: a carta aparece, falta a segunda.
    const peekedOnce = applyAction(state, { type: 'setup-peek', playerId: viewer.id, slot: 2 })
    serverPush(sockets[0], { type: 'sync', room, game: gameSyncFor(peekedOnce, viewer.id) })
    expect(handFaceIds()).toEqual([viewer.hand[2].card.id])

    // Confirmada a segunda, a olhada acabou — sem confirmação: direto para a
    // mesa, com a mão aberta e o painel dizendo quem ainda está olhando.
    const peeked = applyAction(peekedOnce, {
      type: 'setup-peek',
      playerId: viewer.id,
      slot: 0,
    })
    serverPush(sockets[0], { type: 'sync', room, game: gameSyncFor(peeked, viewer.id) })
    expect(screen.getByText(TEXT.look.waiting)).toBeInTheDocument()
    const pending = state.players.slice(1).map((p) => p.name)
    expect(screen.getByText(TEXT.online.status.looking(pending.length, pending.join(', ')))).toBeInTheDocument()
    expect(handFaceIds()).toEqual([
      viewer.hand[0].card.id,
      viewer.hand[2].card.id,
    ])
    // As duas espiadas + a carta virada do descarte inicial.
    expect(facesOnScreen()).toHaveLength(3)
  })

  it('fora da vez, o painel mostra de quem é a vez com o cronômetro e nenhum botão', () => {
    const state = knownTable()
    const actor = state.players[state.actorIndex]
    const viewer = state.players[(state.actorIndex + 1) % state.players.length]
    const room = roomOf(ROOM, state.players.map((p) => player(p.id, p.name)))
    const { sockets } = renderOnline()
    serverOpen(sockets[0])
    serverPush(sockets[0], { type: 'joined', playerId: viewer.id, token: TOKEN, room })
    serverPush(sockets[0], {
      type: 'sync',
      room,
      game: gameSyncFor(state, viewer.id, deadlineFor(actor.id)),
    })

    expect(screen.getByText(TEXT.pass.turnHint(actor.name))).toBeInTheDocument()
    expect(screen.getByText(TEXT.table.timeLeft(30))).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Comprar carta/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Espiar carta/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Pegar do descarte/ })).toBeNull()
    // Nem as pilhas são jogada: fora da vez, o centro da mesa não responde.
    expect(screen.queryByRole('button', { name: new RegExp(`^${TEXT.table.drawPile}:`) })).toBeNull()
    expect(screen.queryByRole('button', { name: new RegExp(`^${TEXT.table.discardPile}:`) })).toBeNull()
    // E a própria mão segue desenhada, com as ocultas fora do alcance do toque.
    expect(screen.queryByRole('button', { name: /quarta posição/ })).toBeNull()
    expect(handFaceIds()).toHaveLength(2)
  })

  it('fora da vez na volta final, o aviso do tchaca continua no painel de espera', () => {
    // Quem abre pediu tchaca e o segundo já jogou: é a vez do terceiro, e quem vê é o quarto.
    const base = knownTable()
    const callerId = actorIdOf(base)
    const state = skipTurn(callTchaca(base))
    const viewer = state.players[(state.actorIndex + 1) % state.players.length]
    const actor = state.players[state.actorIndex]
    const room = roomOf(ROOM, state.players.map((p) => player(p.id, p.name)))
    const { sockets } = renderOnline()
    serverOpen(sockets[0])
    serverPush(sockets[0], { type: 'joined', playerId: viewer.id, token: TOKEN, room })
    serverPush(sockets[0], {
      type: 'sync',
      room,
      game: gameSyncFor(state, viewer.id, deadlineFor(actor.id)),
    })

    expect(screen.getByText(TEXT.pass.turnHint(actor.name))).toBeInTheDocument()
    const caller = state.players.find((candidate) => candidate.id === callerId)
    expect(screen.getByText(TEXT.table.finalLap(caller?.name ?? callerId))).toBeInTheDocument()
  })

  it('fora da vez, tocar a própria mão não manda jogada nenhuma', async () => {
    // Fase decide (há carta virada): a mão fica clicável, mas o toque é decorativo.
    const base = knownTable()
    const state = applyAction(base, { type: 'flip', playerId: actorIdOf(base) })
    const viewer = state.players[(state.actorIndex + 1) % state.players.length]
    const room = roomOf(ROOM, state.players.map((p) => player(p.id, p.name)))
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    serverPush(sockets[0], { type: 'joined', playerId: viewer.id, token: TOKEN, room })
    serverPush(sockets[0], {
      type: 'sync',
      room,
      game: gameSyncFor(state, viewer.id, deadlineFor(state.players[state.actorIndex].id)),
    })

    await user.click(
      screen.getByRole('button', { name: /primeira posição.*Toque para escolher/ }),
    )
    expect(sockets[0].sentPayloads()).toEqual([])
  })

  it('toca o som de notificação apenas quando passa a ser a vez do jogador', () => {
    const play = vi.fn(() => Promise.resolve())
    const audioInstances: { src: string; currentTime: number }[] = []
    class FakeAudio {
      src: string
      currentTime = 0
      play = play
      constructor(src: string) {
        this.src = src
        audioInstances.push(this)
      }
    }
    vi.stubGlobal('Audio', FakeAudio)

    try {
      const state = knownTable()
      const actor = state.players[state.actorIndex]
      const viewer = state.players[(state.actorIndex + 1) % state.players.length]
      const room = roomOf(ROOM, state.players.map((p) => player(p.id, p.name)))
      const { sockets } = renderOnline()
      serverOpen(sockets[0])
      serverPush(sockets[0], { type: 'joined', playerId: viewer.id, token: TOKEN, room })
      serverPush(sockets[0], {
        type: 'sync',
        room,
        game: gameSyncFor(state, viewer.id, deadlineFor(actor.id)),
      })

      // Ainda é a vez de outro jogador: não toca.
      expect(play).not.toHaveBeenCalled()

      // Passa a vez para este jogador: toca uma vez.
      const myTurnState = { ...state, actorIndex: (state.actorIndex + 1) % state.players.length }
      serverPush(sockets[0], {
        type: 'sync',
        room,
        game: gameSyncFor(myTurnState, viewer.id, deadlineFor(viewer.id)),
      })
      expect(audioInstances[0]?.src).toBe('/sounds/turn-notify.mp3')
      expect(play).toHaveBeenCalledTimes(1)

      // Muda para decide no mesmo turno: continua sendo a vez dele, não repete.
      const decideState = applyAction(myTurnState, { type: 'flip', playerId: viewer.id })
      serverPush(sockets[0], {
        type: 'sync',
        room,
        game: gameSyncFor(decideState, viewer.id, deadlineFor(viewer.id)),
      })
      expect(play).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('não toca o som quando a preferência turnSound está desligada', () => {
    const play = vi.fn(() => Promise.resolve())
    class FakeAudio {
      currentTime = 0
      play = play
    }
    vi.stubGlobal('Audio', FakeAudio)
    localStorage.setItem('tchaca-settings:v1', JSON.stringify({ turnSound: false }))

    try {
      const state = knownTable()
      const actor = state.players[state.actorIndex]
      const viewer = state.players[(state.actorIndex + 1) % state.players.length]
      const room = roomOf(ROOM, state.players.map((p) => player(p.id, p.name)))
      const { sockets } = renderOnline()
      serverOpen(sockets[0])
      serverPush(sockets[0], { type: 'joined', playerId: viewer.id, token: TOKEN, room })
      serverPush(sockets[0], {
        type: 'sync',
        room,
        game: gameSyncFor(state, viewer.id, deadlineFor(actor.id)),
      })

      const myTurnState = { ...state, actorIndex: (state.actorIndex + 1) % state.players.length }
      serverPush(sockets[0], {
        type: 'sync',
        room,
        game: gameSyncFor(myTurnState, viewer.id, deadlineFor(viewer.id)),
      })
      expect(play).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('a chamada do tchaca substitui o aviso: quem entra na vez na explosão não ouve o som de turno', () => {
    const play = vi.fn(() => Promise.resolve())
    class FakeAudio {
      currentTime = 0
      play = play
    }
    vi.stubGlobal('Audio', FakeAudio)

    try {
      const state = knownTable()
      const actor = state.players[state.actorIndex]
      const viewer = state.players[(state.actorIndex + 1) % state.players.length]
      const room = roomOf(ROOM, state.players.map((p) => player(p.id, p.name)))
      const { sockets } = renderOnline()
      serverOpen(sockets[0])
      serverPush(sockets[0], { type: 'joined', playerId: viewer.id, token: TOKEN, room })
      serverPush(sockets[0], {
        type: 'sync',
        room,
        game: gameSyncFor(state, viewer.id, deadlineFor(actor.id)),
      })
      expect(play).not.toHaveBeenCalled()

      // O tchaca do p1 encerra o próprio turno e abre o do p2 no mesmo estado:
      // a vez começa junto com a explosão, e o estrondo toma o lugar do aviso.
      const blastState = {
        ...state,
        actorIndex: (state.actorIndex + 1) % state.players.length,
        tchaca: { callerId: actor.id },
        log: [...state.log, { type: 'tchaca' as const, playerId: actor.id }],
      }
      serverPush(sockets[0], {
        type: 'sync',
        room,
        game: gameSyncFor(blastState, viewer.id, deadlineFor(viewer.id)),
      })
      expect(play).not.toHaveBeenCalled()
      expect(screen.getByRole('alert')).toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('os turnos seguintes da volta final continuam com o aviso de vez', () => {
    const play = vi.fn(() => Promise.resolve())
    const audioInstances: { src: string }[] = []
    class FakeAudio {
      src: string
      currentTime = 0
      play = play
      constructor(src: string) {
        this.src = src
        audioInstances.push(this)
      }
    }
    vi.stubGlobal('Audio', FakeAudio)

    try {
      const state = knownTable()
      const caller = state.players[state.actorIndex]
      const viewer = state.players[(state.actorIndex + 2) % state.players.length]
      const room = roomOf(ROOM, state.players.map((p) => player(p.id, p.name)))
      const { sockets } = renderOnline()
      serverOpen(sockets[0])
      serverPush(sockets[0], { type: 'joined', playerId: viewer.id, token: TOKEN, room })
      serverPush(sockets[0], {
        type: 'sync',
        room,
        game: gameSyncFor(state, viewer.id, deadlineFor(caller.id)),
      })

      // O tchaca chega com a vez no jogador seguinte: para este cliente, só a
      // explosão na tela — sem transição de vez, sem som.
      const tchacaState = {
        ...state,
        actorIndex: (state.actorIndex + 1) % state.players.length,
        tchaca: { callerId: caller.id },
        log: [...state.log, { type: 'tchaca' as const, playerId: caller.id }],
      }
      serverPush(sockets[0], {
        type: 'sync',
        room,
        game: gameSyncFor(
          tchacaState,
          viewer.id,
          deadlineFor(tchacaState.players[tchacaState.actorIndex].id),
        ),
      })
      expect(play).not.toHaveBeenCalled()

      // Quando a volta chega neste jogador, o tchaca já estava em andamento —
      // sem explosão nova, e o aviso toca.
      const myTurnState = { ...tchacaState, actorIndex: (state.actorIndex + 2) % state.players.length }
      serverPush(sockets[0], {
        type: 'sync',
        room,
        game: gameSyncFor(myTurnState, viewer.id, deadlineFor(viewer.id)),
      })
      expect(audioInstances[0]?.src).toBe('/sounds/turn-notify.mp3')
      expect(play).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('reconectar no meio da volta final com a própria vez toca o aviso normal', () => {
    const play = vi.fn(() => Promise.resolve())
    const audioInstances: { src: string }[] = []
    class FakeAudio {
      src: string
      currentTime = 0
      play = play
      constructor(src: string) {
        this.src = src
        audioInstances.push(this)
      }
    }
    vi.stubGlobal('Audio', FakeAudio)

    try {
      // O estado já chega com tchaca em andamento e a vez deste cliente: na
      // montagem não há explosão (a borda não existe), então o aviso toca.
      const base = knownTable()
      const caller = base.players[base.actorIndex]
      const state = {
        ...base,
        actorIndex: (base.actorIndex + 1) % base.players.length,
        tchaca: { callerId: caller.id },
        log: [...base.log, { type: 'tchaca' as const, playerId: caller.id }],
      }
      const { sockets } = renderOnline()
      serverOpen(sockets[0])
      enterGame(sockets, state)

      expect(screen.queryByRole('alert')).toBeNull()
      expect(audioInstances[0]?.src).toBe('/sounds/turn-notify.mp3')
      expect(play).toHaveBeenCalledTimes(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('pós-jogo', () => {
  /** Partida encerrada: p1 estourou o limite de 50 pontos na rodada. */
  function gameOverState(): GameState {
    const state = playRound(openedRound([60, 1, 2, 3], 50))
    if (state.phase !== 'game-over') throw new Error('fixture não chegou ao game-over')
    return state
  }

  it('mostra o contador de prontos e Continuar manda ready para o servidor', async () => {
    const state = gameOverState()
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    const me = state.players[0].id
    const room = roomOf(
      ROOM,
      state.players.map((p) => player(p.id, p.name)),
    )
    serverPush(sockets[0], { type: 'joined', playerId: me, token: TOKEN, room })
    serverPush(sockets[0], { type: 'sync', room, game: gameSyncFor(state, me) })

    expect(screen.getByText(TEXT.gameOver.title)).toBeInTheDocument()
    expect(screen.getByText(TEXT.gameOver.readyCount(0, state.players.length))).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: TEXT.gameOver.continue }))
    expect(sockets[0].sentPayloads()).toEqual([{ type: 'ready' }])

    // O servidor confirma este cliente como pronto: o botão vira espera e o
    // contador mostra quem já pediu.
    const confirmed = roomOf(ROOM, [
      player(me, state.players[0].name, true, true),
      ...state.players.slice(1).map((p) => player(p.id, p.name)),
    ])
    serverPush(sockets[0], { type: 'sync', room: confirmed, game: gameSyncFor(state, me) })
    expect(screen.getByText(TEXT.gameOver.meReady)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: TEXT.gameOver.continue })).toBeNull()
    expect(screen.getByText(TEXT.gameOver.readyCount(1, state.players.length))).toBeInTheDocument()
  })
})

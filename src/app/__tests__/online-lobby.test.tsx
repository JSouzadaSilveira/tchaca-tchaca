// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { TEXT } from '../../i18n/pt-BR'
import { SetupScreen } from '../screens/SetupScreen'
import { player, renderOnline, roomOf, serverOpen, serverPush } from './online-fixtures'

describe('lobby online', () => {
  it('cria a sala e mostra o código com a lista de lugares', async () => {
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])

    await user.type(screen.getByLabelText(TEXT.online.lobby.name), 'Ana')
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.create }))

    // O padrão de tempo por turno e o de pontuação-limite vão juntos no create.
    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'create', name: 'Ana', scoreLimit: 50, turnSeconds: 30 },
    ])

    serverPush(sockets[0], {
      type: 'joined',
      playerId: 'p1',
      token: 'token-1',
      room: roomOf('ABCD', [player('p1', 'Ana')]),
    })

    expect(screen.getByText('ABCD')).toBeInTheDocument()
    expect(screen.getByText('Ana')).toBeInTheDocument()
    // A regra da casa aparece já na sala.
    expect(screen.getByText(TEXT.online.room.turnTime(30))).toBeInTheDocument()
    // As credenciais do lugar ficam guardadas para a reconexão reentrar sozinha.
    expect(JSON.parse(localStorage.getItem('tchaca-online:v1') ?? 'null')).toEqual({
      code: 'ABCD',
      playerId: 'p1',
      token: 'token-1',
      name: 'Ana',
    })
  })

  it('o anfitrião só começa com a mesa completa', async () => {
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    await user.type(screen.getByLabelText(TEXT.online.lobby.name), 'Ana')
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.create }))
    serverPush(sockets[0], {
      type: 'joined',
      playerId: 'p1',
      token: 'token-1',
      room: roomOf('ABCD', [player('p1', 'Ana')]),
    })

    // Sozinho, não dá: falta um jogador.
    const start = () => screen.getByRole('button', { name: TEXT.online.room.start })
    expect(start()).toBeDisabled()
    expect(screen.getByText(TEXT.online.room.missing(1))).toBeInTheDocument()

    // Um amigo entrou: com 2 já dá para começar.
    serverPush(sockets[0], {
      type: 'sync',
      room: roomOf('ABCD', [player('p1', 'Ana'), player('p2', 'Beto')]),
      game: null,
    })
    expect(start()).toBeEnabled()

    // Quem não é anfitrião não vê o botão, só a espera.
    serverPush(sockets[0], {
      type: 'sync',
      room: { ...roomOf('ABCD', [player('p2', 'Beto'), player('p1', 'Ana')]), hostId: 'p2' },
      game: null,
    })
    expect(screen.queryByRole('button', { name: TEXT.online.room.start })).toBeNull()
    expect(screen.getByText(TEXT.online.room.waitingHost)).toBeInTheDocument()
  })

  it('o tempo por turno escolhido vai no create', async () => {
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    await user.type(screen.getByLabelText(TEXT.online.lobby.name), 'Ana')
    // Preset de 15 segundos.
    await user.click(screen.getByRole('button', { name: '15' }))
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.create }))
    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'create', name: 'Ana', scoreLimit: 50, turnSeconds: 15 },
    ])

    // "Sem limite" manda zero.
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.turnUnlimited }))
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.create }))
    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'create', name: 'Ana', scoreLimit: 50, turnSeconds: 15 },
      { type: 'create', name: 'Ana', scoreLimit: 50, turnSeconds: 0 },
    ])
  })

  it('o limite de pontos escolhido vai no create', async () => {
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    await user.type(screen.getByLabelText(TEXT.online.lobby.name), 'Ana')
    // Preset de 25 pontos.
    await user.click(screen.getByRole('button', { name: '25' }))
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.create }))
    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'create', name: 'Ana', scoreLimit: 25, turnSeconds: 30 },
    ])

    // Outro preset; o "outro valor" digitado já é coberto pelos testes do setup.
    await user.click(screen.getByRole('button', { name: '100' }))
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.create }))
    expect(sockets[0].sentPayloads()).toEqual([
      { type: 'create', name: 'Ana', scoreLimit: 25, turnSeconds: 30 },
      { type: 'create', name: 'Ana', scoreLimit: 100, turnSeconds: 30 },
    ])
  })

  it('entra num código digitado e pede nome e código antes de mandar qualquer coisa', async () => {
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])

    // Nome em branco: mensagem local e nenhuma mensagem na rede.
    const alerts = screen.getAllByRole('alert')
    expect(
      alerts.some((alert) => alert.textContent === TEXT.online.lobby.nameRequired),
    ).toBe(true)
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.create }))
    expect(sockets[0].sentPayloads()).toEqual([])

    await user.type(screen.getByLabelText(TEXT.online.lobby.name), 'Ana')
    // Quem entra troca o modo: as configurações de sala nem aparecem.
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.modeJoin }))
    await user.type(screen.getByLabelText(TEXT.online.lobby.code), 'zz9')
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.join }))

    // O código vai normalizado em maiúsculas.
    expect(sockets[0].sentPayloads()).toEqual([{ type: 'join', code: 'ZZ9', name: 'Ana' }])
  })

  it('só quem cria vê as configurações de sala; quem entra vê só o código', async () => {
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    await user.type(screen.getByLabelText(TEXT.online.lobby.name), 'Ana')

    // No modo criar (padrão): regra da casa à vista, código de fora.
    expect(screen.getByRole('button', { name: '15' })).toBeInTheDocument()
    expect(screen.queryByLabelText(TEXT.online.lobby.code)).toBeNull()

    // Trocou para entrar: só o código; nenhuma configuração de sala.
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.modeJoin }))
    expect(screen.getByLabelText(TEXT.online.lobby.code)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '15' })).toBeNull()
    expect(screen.queryByRole('button', { name: '25' })).toBeNull()
    expect(screen.queryByLabelText(TEXT.setup.customLimit)).toBeNull()

    // E voltou: as configurações retornam com o que foi escolhido antes.
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.modeCreate }))
    expect(screen.queryByLabelText(TEXT.online.lobby.code)).toBeNull()
    expect(screen.getByRole('button', { name: '15' })).toBeInTheDocument()
  })

  it('recusa de sala desconhecida vira mensagem amigável e limpa a sessão', async () => {
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    await user.type(screen.getByLabelText(TEXT.online.lobby.name), 'Ana')
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.modeJoin }))
    await user.type(screen.getByLabelText(TEXT.online.lobby.code), 'ABCD')
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.join }))

    serverPush(sockets[0], { type: 'error', code: 'room-not-found' })

    expect(screen.getByText(TEXT.online.errors['room-not-found'])).toBeInTheDocument()
    // Ainda no lobby: pode tentar outro código na hora.
    expect(screen.getByRole('button', { name: TEXT.online.lobby.join })).toBeInTheDocument()
    expect(localStorage.getItem('tchaca-online:v1')).toBeNull()

    // O aviso sai da tela quando dispensado.
    await user.click(screen.getByRole('button', { name: TEXT.rules.close }))
    expect(screen.queryByText(TEXT.online.errors['room-not-found'])).toBeNull()
  })

  it('sair e encerrar a sala pedem confirmação; só o confirmar manda mensagem', async () => {
    const { user, sockets } = renderOnline()
    serverOpen(sockets[0])
    await user.type(screen.getByLabelText(TEXT.online.lobby.name), 'Ana')
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.create }))
    serverPush(sockets[0], {
      type: 'joined',
      playerId: 'p1',
      token: 'token-1',
      room: roomOf('ABCD', [player('p1', 'Ana')]),
    })

    // Sair: cancelar não manda nada.
    await user.click(screen.getByRole('button', { name: TEXT.online.room.leave }))
    await user.click(
      within(screen.getByRole('dialog', { name: TEXT.confirm.leaveRoomTitle })).getByRole(
        'button',
        { name: TEXT.table.cancel },
      ),
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(sockets[0].sentPayloads()).toHaveLength(1) // só o create

    // Encerrar para todos: cancelar idem…
    await user.click(screen.getByRole('button', { name: TEXT.online.room.closeRoom }))
    await user.click(
      within(screen.getByRole('dialog', { name: TEXT.confirm.closeRoomTitle })).getByRole(
        'button',
        { name: TEXT.table.cancel },
      ),
    )
    expect(sockets[0].sentPayloads()).toHaveLength(1)

    // …e confirmar manda o encerramento, que acaba a sala de todo mundo.
    await user.click(screen.getByRole('button', { name: TEXT.online.room.closeRoom }))
    await user.click(
      within(screen.getByRole('dialog', { name: TEXT.confirm.closeRoomTitle })).getByRole(
        'button',
        { name: TEXT.confirm.closeRoomConfirm },
      ),
    )
    expect(sockets[0].sentPayloads().slice(-1)).toEqual([{ type: 'close-room' }])
  })

  it('o botão de jogar online aparece na tela de configuração quando há modo online', async () => {
    const user = userEvent.setup()
    const onOnline = vi.fn()
    render(
      <SetupScreen
        defaults={{ names: [], scoreLimit: 50 }}
        onStart={() => {}}
        onOnline={onOnline}
      />,
    )

    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.title }))
    expect(onOnline).toHaveBeenCalledTimes(1)
  })
})

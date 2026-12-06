// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { openedRound, playRound } from '../../engine/__tests__/helpers'
import { TEXT } from '../../i18n/pt-BR'
import { beforeRoundEnd, facesOnScreen, renderSetup, renderShell } from './fixtures'

// O setup agora lembra os defaults no aparelho: cada teste começa do zero.
afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('fim de rodada', () => {
  it('o resultado só aparece depois de confirmar, e então mostra todas as cartas', async () => {
    const state = beforeRoundEnd()
    const last = state.players[state.actorIndex]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${last.name}` }))

    // Último turno da volta final: só resta passar a vez.
    expect(screen.queryByRole('button', { name: TEXT.table.call })).toBeNull()
    await user.click(screen.getByRole('button', { name: TEXT.table.pass }))

    expect(
      screen.getByRole('heading', { name: `Rodada ${state.round} encerrada` }),
    ).toBeInTheDocument()
    expect(facesOnScreen()).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: TEXT.pass.reveal }))
    expect(
      screen.getByRole('heading', { name: TEXT.summary.title(state.round) }),
    ).toBeInTheDocument()
    // As quatro cartas de cada um dos quatro jogadores.
    expect(facesOnScreen()).toHaveLength(16)
    expect(screen.getByText(TEXT.summary.zero)).toBeInTheDocument()
    expect(screen.getByText(TEXT.summary.caller('Jogador 1'))).toBeInTheDocument()

    // A próxima rodada recomeça a olhada. Quem ficou com o aparelho (Jogador 4,
    // que passou a vez por último) ainda tem a própria olhada pendente: segue
    // direto para as cartas dele, sem fila.
    await user.click(screen.getByRole('button', { name: TEXT.summary.next }))
    expect(screen.getByRole('heading', { name: TEXT.look.title })).toBeInTheDocument()
    expect(screen.getByText(TEXT.look.pickTwo)).toBeInTheDocument()
    // Só a carta virada no início está aberta; a mão segue toda para baixo.
    expect(facesOnScreen()).toHaveLength(1)
  })

  it('o fim de jogo mostra o vencedor e volta ao início', async () => {
    // Jogador 1 pede tchaca-tchaca com 0 pontos e vence; Jogador 2 atinge o limite de 20.
    const state = playRound(openedRound([0, 20, 9, 9], 20))
    const { user, onRestart } = renderShell(state)

    expect(screen.getByRole('heading', { name: TEXT.pass.gameOver })).toBeInTheDocument()
    expect(facesOnScreen()).toHaveLength(0)

    await user.click(screen.getByRole('button', { name: TEXT.pass.reveal }))
    expect(screen.getByText(TEXT.gameOver.wins('Jogador 1'))).toBeInTheDocument()

    // O vencedor abre a classificação com a marca; empate entre perdedores
    // (Jogador 3 e 4, com 9) resolve pela ordem da mesa, estável.
    const standings = screen.getByLabelText(TEXT.gameOver.standings)
    const rows = within(standings).getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    expect(rows[0]).toHaveTextContent('Jogador 1')
    expect(within(rows[0]).getByText(TEXT.gameOver.badge)).toBeInTheDocument()
    expect(rows[1]).toHaveTextContent('Jogador 3')
    expect(rows[2]).toHaveTextContent('Jogador 4')
    expect(rows[3]).toHaveTextContent('Jogador 2')

    await user.click(screen.getByRole('button', { name: TEXT.gameOver.again }))
    expect(onRestart).toHaveBeenCalledTimes(1)
  })

  it('o botão de encerrar no cabeçalho pede confirmação e só aí volta ao setup', async () => {
    const state = beforeRoundEnd()
    const last = state.players[state.actorIndex]
    const { user, onRestart } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${last.name}` }))

    await user.click(screen.getByRole('button', { name: TEXT.confirm.endGameTitle }))
    const dialog = screen.getByRole('dialog', { name: TEXT.confirm.endGameTitle })
    // O aviso diz que a partida não fica guardada.
    expect(within(dialog).getByText(TEXT.confirm.endGameText)).toBeInTheDocument()

    // Cancelar fica na partida.
    await user.click(within(dialog).getByRole('button', { name: TEXT.table.cancel }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onRestart).not.toHaveBeenCalled()

    // Confirmar sai de vez.
    await user.click(screen.getByRole('button', { name: TEXT.confirm.endGameTitle }))
    await user.click(
      within(screen.getByRole('dialog', { name: TEXT.confirm.endGameTitle })).getByRole(
        'button',
        { name: TEXT.confirm.endGameConfirm },
      ),
    )
    expect(onRestart).toHaveBeenCalledTimes(1)
  })
})

describe('tela de configuração', () => {
  it('começa a partida com os nomes digitados', async () => {
    const { user } = await renderSetup()

    await user.clear(screen.getByLabelText('Jogador 1'))
    await user.type(screen.getByLabelText('Jogador 1'), 'Ana')
    await user.clear(screen.getByLabelText('Jogador 2'))
    await user.type(screen.getByLabelText('Jogador 2'), 'Bia')
    await user.click(screen.getByRole('button', { name: TEXT.setup.start }))

    // A rodada abre na olhada inicial: quem começa é sorteado e cada pendente
    // tem o próprio botão; ninguém vê carta antes de pegar o aparelho.
    expect(screen.getByRole('heading', { name: TEXT.pass.lookTitle })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sou Ana' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sou Bia' })).toBeInTheDocument()
    expect(facesOnScreen()).toHaveLength(0)
  })

  it('não deixa começar com dois jogadores de mesmo nome', async () => {
    const { user } = await renderSetup()

    await user.clear(screen.getByLabelText('Jogador 2'))
    await user.type(screen.getByLabelText('Jogador 2'), 'Jogador 1')

    expect(screen.getByRole('alert')).toHaveTextContent(TEXT.setup.nameTaken)
    expect(screen.getByRole('button', { name: TEXT.setup.start })).toBeDisabled()
  })

  it('não deixa começar com nome em branco', async () => {
    const { user } = await renderSetup()

    await user.clear(screen.getByLabelText('Jogador 2'))

    expect(screen.getByRole('alert')).toHaveTextContent(TEXT.setup.nameBlank)
    expect(screen.getByRole('button', { name: TEXT.setup.start })).toBeDisabled()
  })

  it('deixa escolher 6 jogadores e outra pontuação-limite', async () => {
    const { user } = await renderSetup()

    expect(screen.queryByLabelText('Jogador 6')).toBeNull()
    await user.click(screen.getByRole('button', { name: '6' }))
    expect(screen.getByLabelText('Jogador 6')).toBeInTheDocument()

    await user.type(screen.getByLabelText(TEXT.setup.customLimit), '30')
    await user.click(screen.getByRole('button', { name: TEXT.setup.start }))

    // A fila da olhada espera qualquer um dos seis, um de cada vez.
    expect(screen.getByRole('heading', { name: TEXT.pass.lookTitle })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Sou Jogador 6' })).toBeInTheDocument()
    expect(facesOnScreen()).toHaveLength(0)
  })

  it('recusa pontuação-limite que não é um número inteiro positivo', async () => {
    const { user } = await renderSetup()

    await user.type(screen.getByLabelText(TEXT.setup.customLimit), '0')

    expect(screen.getByRole('alert')).toHaveTextContent(TEXT.setup.limitInvalid)
    expect(screen.getByRole('button', { name: TEXT.setup.start })).toBeDisabled()
  })

  it('abre e fecha as regras', async () => {
    const { user } = await renderSetup()

    await user.click(screen.getByRole('button', { name: TEXT.setup.rules }))
    expect(screen.getByRole('dialog', { name: TEXT.rules.title })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: TEXT.rules.close }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('os nomes e o limite da última partida voltam preenchidos depois de recarregar', async () => {
    const { user, unmount } = await renderSetup()
    await user.clear(screen.getByLabelText('Jogador 1'))
    await user.type(screen.getByLabelText('Jogador 1'), 'Ana')
    await user.clear(screen.getByLabelText('Jogador 2'))
    await user.type(screen.getByLabelText('Jogador 2'), 'Bia')
    await user.click(screen.getByRole('button', { name: '25' }))
    await user.click(screen.getByRole('button', { name: TEXT.setup.start }))
    unmount()

    // Uma montagem nova simula o recarregar da página — e atravessa o menu de novo.
    await renderSetup()
    expect(screen.getByLabelText('Jogador 1')).toHaveValue('Ana')
    expect(screen.getByLabelText('Jogador 2')).toHaveValue('Bia')
    expect(screen.getByRole('button', { name: '25' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('o botão de voltar no setup devolve ao menu', async () => {
    const { user } = await renderSetup()

    await user.click(screen.getByRole('button', { name: TEXT.setup.back }))

    // De volta ao menu: os dois caminhos estão na mesa de novo.
    expect(
      screen.getByRole('button', { name: TEXT.menu.online.title }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: TEXT.menu.sameDevice.title }),
    ).toBeInTheDocument()
  })
})

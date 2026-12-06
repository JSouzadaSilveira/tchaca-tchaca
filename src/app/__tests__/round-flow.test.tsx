// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from '../../App'
import { openedRound, playRound } from '../../engine/__tests__/helpers'
import { TEXT } from '../../i18n/pt-BR'
import { beforeRoundEnd, facesOnScreen, renderShell } from './fixtures'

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

    await user.click(screen.getByRole('button', { name: TEXT.gameOver.again }))
    expect(onRestart).toHaveBeenCalledTimes(1)
  })
})

describe('tela de configuração', () => {
  it('começa a partida com os nomes digitados', async () => {
    const user = userEvent.setup()
    render(<App />)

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
    const user = userEvent.setup()
    render(<App />)

    await user.clear(screen.getByLabelText('Jogador 2'))
    await user.type(screen.getByLabelText('Jogador 2'), 'Jogador 1')

    expect(screen.getByRole('alert')).toHaveTextContent(TEXT.setup.nameTaken)
    expect(screen.getByRole('button', { name: TEXT.setup.start })).toBeDisabled()
  })

  it('não deixa começar com nome em branco', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.clear(screen.getByLabelText('Jogador 2'))

    expect(screen.getByRole('alert')).toHaveTextContent(TEXT.setup.nameBlank)
    expect(screen.getByRole('button', { name: TEXT.setup.start })).toBeDisabled()
  })

  it('deixa escolher 6 jogadores e outra pontuação-limite', async () => {
    const user = userEvent.setup()
    render(<App />)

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
    const user = userEvent.setup()
    render(<App />)

    await user.type(screen.getByLabelText(TEXT.setup.customLimit), '0')

    expect(screen.getByRole('alert')).toHaveTextContent(TEXT.setup.limitInvalid)
    expect(screen.getByRole('button', { name: TEXT.setup.start })).toBeDisabled()
  })

  it('abre e fecha as regras', async () => {
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: TEXT.setup.rules }))
    expect(screen.getByRole('dialog', { name: TEXT.rules.title })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: TEXT.rules.close }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

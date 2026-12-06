// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { applyAction, createSeededRng } from '../../engine'
import { finishSetup, newGame, openedRound, playRound } from '../../engine/__tests__/helpers'
import { TEXT } from '../../i18n/pt-BR'
import { facesOnScreen, renderShell } from './fixtures'

/** Uma partida no meio da rodada 2: a rodada 1 já está no histórico. */
function midGame() {
  const round1 = playRound(openedRound([1, 3, 5, 7], 1000))
  return finishSetup(applyAction(round1, { type: 'next-round' }, createSeededRng(5)))
}

describe('placar responsivo', () => {
  it('a faixa é um botão que abre o sheet com jogadores e rodadas', async () => {
    const { user } = renderShell(midGame())

    // No mesmo aparelho, quem está com ele confirma quem é antes da mesa.
    await user.click(screen.getByRole('button', { name: 'Sou Jogador 2' }))

    // Na mesa, a faixa resume: o placar completo fica atrás do toque.
    const band = screen.getByRole('button', { name: new RegExp(TEXT.table.standings) })
    expect(band).toHaveAttribute('aria-haspopup', 'dialog')

    await user.click(band)
    const sheet = screen.getByRole('dialog', { name: TEXT.table.standings })
    // Placar cheio: a rodada 1 apareceu com o resultado de cada um e o total.
    expect(within(sheet).getByText(TEXT.scoreboard.historyRound(1))).toBeInTheDocument()
    expect(within(sheet).getByText(TEXT.scoreboard.historyTotal)).toBeInTheDocument()
    // p1 pediu tchaca-tchaca com a menor soma e zerou; os outros entraram.
    expect(within(sheet).getByText(TEXT.summary.zero)).toBeInTheDocument()
    expect(within(sheet).getByText(TEXT.summary.earned(3))).toBeInTheDocument()
    expect(within(sheet).getByText(TEXT.summary.earned(7))).toBeInTheDocument()
  })

  it('o sheet fecha por botão e por Esc, e o foco volta para a faixa', async () => {
    const { user } = renderShell(midGame())
    await user.click(screen.getByRole('button', { name: 'Sou Jogador 2' }))
    const band = screen.getByRole('button', { name: new RegExp(TEXT.table.standings) })

    await user.click(band)
    await user.click(
      within(screen.getByRole('dialog', { name: TEXT.table.standings })).getByRole('button', {
        name: TEXT.rules.close,
      }),
    )
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(band)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(band).toHaveFocus()
  })

  it('a olhada inicial mostra o placar e ele traz os zeros e o limite', async () => {
    const { user } = renderShell(newGame(4))
    await user.click(screen.getByRole('button', { name: 'Sou Jogador 1' }))

    // A faixa está lá desde a olhada e nenhuma carta a mais aparece.
    expect(
      screen.getByRole('button', { name: new RegExp(TEXT.table.standings) }),
    ).toBeInTheDocument()
    expect(facesOnScreen()).toHaveLength(1) // só a carta virada no início
    // A linha do limite aparece na faixa e no bloco inline.
    expect(screen.getAllByText(TEXT.scoreboard.toLimit(50, 50)).length).toBeGreaterThan(0)
  })

  it('no fim da rodada, o placar inline mostra o delta e a linha do limite', () => {
    const state = playRound(openedRound([1, 3, 5, 7], 50))
    renderShell(state)

    // PassDeviceScreen mantém o placar inline: chips com o delta da rodada…
    expect(screen.getByText(TEXT.summary.zero)).toBeInTheDocument()
    expect(screen.getByText(TEXT.summary.earned(3))).toBeInTheDocument()
    // …e, uma vez por placar, quanto falta para o limite (p1 zerou: faltam 50).
    expect(screen.getByText(TEXT.scoreboard.toLimit(50, 50))).toBeInTheDocument()
  })
})

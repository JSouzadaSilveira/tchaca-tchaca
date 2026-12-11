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

describe('placar lateral', () => {
  it('a aba mostra o líder e abre o leaderboard com as rodadas', async () => {
    const { user } = renderShell(midGame())
    // No mesmo aparelho, quem está com ele confirma quem é antes da mesa.
    await user.click(screen.getByRole('button', { name: 'Sou Jogador 2' }))

    // A aba fechada nunca fica muda: mostra quem lidera (p1 zerou a rodada 1).
    expect(screen.getByText(TEXT.scoreboard.tabLeader('Jogador 1', 0))).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: TEXT.scoreboard.open }))

    // Leaderboard: menos pontos em primeiro — Jogador 1 abre em 1º, Jogador 4 fecha.
    const ranking = screen.getByRole('list', { name: TEXT.table.standings })
    const rows = within(ranking).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('Jogador 1')
    expect(within(rows[0]).getByText(TEXT.scoreboard.rank(1))).toBeInTheDocument()
    expect(rows[1]).toHaveTextContent('Jogador 2')
    expect(rows[3]).toHaveTextContent('Jogador 4')

    // O histórico de rodadas acompanha, com o resultado de cada uma.
    expect(screen.getByText(TEXT.scoreboard.historyRound(1))).toBeInTheDocument()
    expect(screen.getByText(TEXT.scoreboard.historyTotal)).toBeInTheDocument()
    expect(screen.getByText(TEXT.summary.earned(3))).toBeInTheDocument()

    // Fecha pelo × e a aba volta.
    await user.click(screen.getByRole('button', { name: TEXT.scoreboard.close }))
    expect(screen.queryByRole('list', { name: TEXT.table.standings })).toBeNull()
    expect(screen.getByRole('button', { name: TEXT.scoreboard.open })).toBeInTheDocument()

    // Abre de novo e fecha ao clicar fora do placar.
    await user.click(screen.getByRole('button', { name: TEXT.scoreboard.open }))
    const drawer = screen.getByRole('complementary', { name: TEXT.table.standings })
    await user.click(drawer)
    expect(screen.getByRole('complementary', { name: TEXT.table.standings })).toBeInTheDocument()

    await user.click(document.body)
    expect(screen.queryByRole('complementary', { name: TEXT.table.standings })).toBeNull()
  })

  it('a olhada inicial traz a aba do placar e o aviso flutuante com o contexto', async () => {
    const { user } = renderShell(newGame(4))
    await user.click(screen.getByRole('button', { name: 'Sou Jogador 1' }))

    // A aba está lá desde a olhada e nenhuma carta a mais aparece.
    expect(screen.getByRole('button', { name: TEXT.scoreboard.open })).toBeInTheDocument()
    expect(facesOnScreen()).toHaveLength(1) // só a carta virada no início

    // O card virou aviso flutuante: contexto e progresso entram com ele.
    expect(screen.getByText(TEXT.pass.lookProgress(0, 4))).toBeInTheDocument()

    // O leaderboard aberto traz os zeros e o limite.
    await user.click(screen.getByRole('button', { name: TEXT.scoreboard.open }))
    expect(screen.getByText(TEXT.scoreboard.toLimit(50, 50))).toBeInTheDocument()
    expect(screen.getByText(TEXT.scoreboard.historyEmpty)).toBeInTheDocument()
  })

  it('no fim da rodada, o placar inline de passar o aparelho mostra o delta e o limite', () => {
    const state = playRound(openedRound([1, 3, 5, 7], 50))
    renderShell(state)

    // PassDeviceScreen mantém o placar inline (tela lida de longe), agora em
    // formato leaderboard: chips com o delta da rodada…
    expect(screen.getByText(TEXT.summary.zero)).toBeInTheDocument()
    expect(screen.getByText(TEXT.summary.earned(3))).toBeInTheDocument()
    // …e, uma vez por placar, quanto falta para o limite (p1 zerou: faltam 50).
    expect(screen.getByText(TEXT.scoreboard.toLimit(50, 50))).toBeInTheDocument()
  })
})

// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  expectCardNeverShown,
  expectCardNotDrawn,
  expectCardVisible,
  facesOnScreen,
  handFaceIds,
  knownTable,
  renderShell,
} from './fixtures'

describe('privacidade no mesmo aparelho', () => {
  it('a tela de passar o aparelho não mostra nenhuma carta', async () => {
    const state = knownTable()
    const actor = state.players[state.actorIndex]
    const { user } = renderShell(state)

    expect(
      screen.getByRole('heading', { name: `Passe o aparelho para ${actor.name}` }),
    ).toBeInTheDocument()
    expect(facesOnScreen()).toHaveLength(0)
    for (const player of state.players) {
      for (const slot of player.hand) expectCardNeverShown(slot.card)
    }

    // Só aparecem cartas da mão depois que o jogador confirma que está com o aparelho.
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))
    expect(handFaceIds()).toHaveLength(2)
  })

  it('a mesa mostra só as cartas que o jogador já viu', async () => {
    const state = knownTable()
    const actor = state.players[state.actorIndex]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    const seen = actor.hand.filter((slot) => slot.knownByOwner).map((slot) => slot.card)
    expect(seen).toHaveLength(2)
    for (const card of seen) expectCardVisible(card)
    expect(handFaceIds().sort()).toEqual(seen.map((card) => card.id).sort())

    // As duas que ele ainda não viu.
    for (const slot of actor.hand.filter((handSlot) => !handSlot.knownByOwner)) {
      expectCardNeverShown(slot.card)
    }
    // E todas as dos adversários.
    for (const other of state.players.filter((player) => player !== actor)) {
      for (const slot of other.hand) expectCardNeverShown(slot.card)
    }
  })

  it('ao espiar, a carta olhada aparece só depois da escolha', async () => {
    const state = knownTable()
    const actor = state.players[state.actorIndex]
    const secret = actor.hand[2].card
    const { user } = renderShell(state)

    expectCardNeverShown(secret)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))
    expectCardNeverShown(secret)

    await user.click(screen.getByRole('button', { name: /^Espiar carta/ }))
    expectCardNeverShown(secret)
    await user.click(
      screen.getByRole('button', { name: /terceira posição.*Toque para escolher/ }),
    )
    expectCardVisible(secret)
  })

  it('quando o jogador passa a vez, as cartas dele saem da tela', async () => {
    const state = knownTable()
    const actor = state.players[state.actorIndex]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    await user.click(screen.getByRole('button', { name: /^Virar carta do monte/ }))
    await user.click(screen.getByRole('button', { name: 'Descartar esta carta' }))
    await user.click(screen.getByRole('button', { name: 'Passar a vez' }))

    const next = state.players[(state.actorIndex + 1) % state.players.length]
    expect(
      screen.getByRole('heading', { name: `Passe o aparelho para ${next.name}` }),
    ).toBeInTheDocument()
    expect(facesOnScreen()).toHaveLength(0)
    for (const slot of actor.hand) expectCardNotDrawn(slot.card)
  })
})

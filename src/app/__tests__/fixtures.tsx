// Estado e utilitários compartilhados pelos testes da interface.
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, vi } from 'vitest'
import type { Card, GameState, Rank, Suit } from '../../engine'
import {
  actQuietly,
  callTchaca,
  card,
  gameAtFirstTurn,
  openedRound,
  setHands,
  skipTurn,
} from '../../engine/__tests__/helpers'
import { cardLabel, cardName, TEXT } from '../../i18n/pt-BR'
import { GameProvider } from '../GameProvider'
import { HotSeatShell } from '../HotSeatShell'
import App from '../../App'

// O Vitest roda sem globais, então a limpeza automática da Testing Library não
// é registrada sozinha. Sem isto, a tela de um teste atrapalha o seguinte.
afterEach(() => cleanup())

const RANK_CYCLE: Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const SUIT_CYCLE: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs']

/** Pontos de cada jogador na rodada usada para fechar uma rodada pela interface. */
export const LOW_HANDS = [1, 3, 5, 7]

/** A carta virada no início da rodada, pública, nas mesas dos testes. */
export const STARTER = card('K', 'hearts', 1)

/**
 * Mesa em que cada jogador tem 4 cartas de cara diferente das outras e já viu
 * as posições 0 e 1. O limite é alto para a partida nunca acabar no teste.
 * A carta virada no início não se repete nas mãos, para os testes poderem
 * procurar cartas pelo nome.
 */
export function knownTable(): GameState {
  const base = gameAtFirstTurn(4, 1000)
  let next = 0
  const draw = (): Card => {
    const index = next++
    return card(RANK_CYCLE[index % 13], SUIT_CYCLE[index % 4], Math.floor(index / 13) % 2)
  }
  const table = setHands(base, base.players.map(() => ({ cards: [draw(), draw(), draw(), draw()] })))
  return { ...table, discardPile: [STARTER] }
}

/**
 * Rodada em que p1 pediu tchaca-tchaca, o segundo e o terceiro jogaram e o
 * quarto já agiu. Falta só o quarto passar a vez para a rodada acabar.
 */
export function beforeRoundEnd(): GameState {
  return actQuietly(skipTurn(skipTurn(callTchaca(openedRound(LOW_HANDS)))))
}

/** Monta a interface inteira do modo "mesmo aparelho" sobre um estado escolhido. */
export function renderShell(initialState: GameState) {
  const onRestart = vi.fn()
  const user = userEvent.setup()
  const view = render(
    <GameProvider initialState={initialState}>
      <HotSeatShell onRestart={onRestart} />
    </GameProvider>,
  )
  return { user, onRestart, ...view }
}

/**
 * Monta o app inteiro e atravessa o menu pelo caminho local: o setup chega na
 * tela, como um usuário real chegaria. Para testes da tela de configuração.
 */
export async function renderSetup() {
  const user = userEvent.setup()
  const view = render(<App />)
  await user.click(screen.getByRole('button', { name: TEXT.menu.sameDevice.title }))
  return { user, ...view }
}

/** Todas as cartas desenhadas na tela. */
export function facesOnScreen(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-card-id]'))
}

/** Ids das cartas desenhadas na mão de quem está com o aparelho (sem as cartas públicas da mesa). */
export function handFaceIds(): (string | undefined)[] {
  const hand = document.querySelector('[role="group"][aria-label="Sua mão"]')
  if (!hand) return []
  return Array.from(hand.querySelectorAll<HTMLElement>('[data-card-id]')).map(
    (face) => face.dataset.cardId,
  )
}

/** Confere que a carta está desenhada na tela. */
export function expectCardVisible(card: Card): void {
  if (!document.querySelector(`[data-card-id="${card.id}"]`)) {
    throw new Error(`A carta ${card.id} deveria estar desenhada na tela.`)
  }
}

/** Confere que a carta não está desenhada na tela. */
export function expectCardNotDrawn(card: Card): void {
  if (document.querySelector(`[data-card-id="${card.id}"]`)) {
    throw new Error(`A carta ${card.id} está desenhada na tela.`)
  }
}

/**
 * Confere que a carta não está desenhada nem citada em texto. Como são dois
 * baralhos, só use quando não há carta pública com a mesma cara na tela.
 */
export function expectCardNeverShown(card: Card): void {
  expectCardNotDrawn(card)
  const text = document.body.textContent ?? ''
  if (text.includes(cardLabel(card)) || text.includes(cardName(card))) {
    throw new Error(`A carta ${card.id} é citada na tela.`)
  }
}

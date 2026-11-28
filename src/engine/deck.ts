// Dois baralhos de 52 cartas, sem coringas.
import { RANKS, SUITS } from './cards'
import type { Card } from './types'

export const DECKS = 2
export const DECK_SIZE = 52
export const TOTAL_CARDS = DECKS * DECK_SIZE

/** As 104 cartas, em ordem fixa. O id leva o número do baralho para ser único. */
export function buildDeck(): Card[] {
  const cards: Card[] = []
  for (let deck = 0; deck < DECKS; deck++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({ id: `${deck}-${suit}-${rank}`, suit, rank })
      }
    }
  }
  return cards
}

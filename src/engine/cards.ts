// Cartas, valores e soma da mão.
import type { Card, Rank, Suit } from './types'

export const SUITS: readonly Suit[] = ['hearts', 'diamonds', 'spades', 'clubs']

export const RANKS: readonly Rank[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
]

/** Pontos de cada valor: Ás 1, 2 a 10 nominais, Valete e Dama 10, Rei 0. */
export const RANK_POINTS: Record<Rank, number> = {
  A: 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 10,
  Q: 10,
  K: 0,
}

export function cardPoints(card: Card): number {
  return RANK_POINTS[card.rank]
}

/** Soma dos pontos de um conjunto de cartas. */
export function handPoints(cards: readonly Card[]): number {
  return cards.reduce((sum, card) => sum + cardPoints(card), 0)
}

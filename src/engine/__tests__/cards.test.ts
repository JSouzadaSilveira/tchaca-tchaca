import { describe, expect, it } from 'vitest'
import { RANK_POINTS, SUITS, cardPoints, handPoints } from '../cards'
import { card } from './helpers'

describe('valor das cartas', () => {
  it('Ás vale 1 e os números valem o valor da carta', () => {
    expect(cardPoints(card('A', 'hearts'))).toBe(1)
    expect(cardPoints(card('2', 'hearts'))).toBe(2)
    expect(cardPoints(card('9', 'clubs'))).toBe(9)
    expect(cardPoints(card('10', 'spades'))).toBe(10)
  })

  it('Valete e Dama valem 10 e Rei vale 0', () => {
    expect(cardPoints(card('J', 'diamonds'))).toBe(10)
    expect(cardPoints(card('Q', 'diamonds'))).toBe(10)
    expect(cardPoints(card('K', 'hearts'))).toBe(0)
  })

  it('o valor não muda com o naipe nem com o baralho', () => {
    for (const suit of SUITS) {
      for (let deck = 0; deck < 2; deck++) {
        expect(cardPoints(card('K', suit, deck))).toBe(0)
        expect(cardPoints(card('7', suit, deck))).toBe(7)
      }
    }
  })

  it('a tabela cobre os 13 valores', () => {
    expect(Object.keys(RANK_POINTS)).toHaveLength(13)
  })
})

describe('soma da mão', () => {
  it('soma os valores das quatro cartas', () => {
    const hand = [
      card('A', 'hearts'),
      card('2', 'spades'),
      card('10', 'clubs'),
      card('K', 'diamonds'),
    ]
    expect(handPoints(hand)).toBe(13)
  })

  it('mão só de reis vale 0', () => {
    const hand = [
      card('K', 'hearts'),
      card('K', 'diamonds'),
      card('K', 'clubs'),
      card('K', 'spades'),
    ]
    expect(handPoints(hand)).toBe(0)
  })

  it('Valete, Dama, Rei e Ás somam 21', () => {
    const hand = [
      card('J', 'hearts'),
      card('Q', 'diamonds'),
      card('K', 'clubs'),
      card('A', 'spades'),
    ]
    expect(handPoints(hand)).toBe(21)
  })

  it('a mão máxima vale 40', () => {
    const hand = [
      card('10', 'hearts'),
      card('10', 'diamonds'),
      card('J', 'clubs'),
      card('Q', 'spades'),
    ]
    expect(handPoints(hand)).toBe(40)
  })
})

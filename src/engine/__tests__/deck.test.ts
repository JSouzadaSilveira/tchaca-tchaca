import { describe, expect, it } from 'vitest'
import type { Card } from '..'
import { RANKS, SUITS } from '../cards'
import { DECK_SIZE, TOTAL_CARDS, buildDeck } from '../deck'
import { createSeededRng, shuffle } from '../rng'

describe('baralho', () => {
  const deck = buildDeck()

  it('tem 104 cartas: dois baralhos de 52, sem coringas', () => {
    expect(TOTAL_CARDS).toBe(2 * DECK_SIZE)
    expect(deck).toHaveLength(104)
  })

  it('todas as cartas têm id diferente', () => {
    expect(new Set(deck.map((c) => c.id)).size).toBe(TOTAL_CARDS)
  })

  it('tem 8 cartas de cada valor: 4 naipes em 2 baralhos', () => {
    for (const rank of RANKS) {
      expect(deck.filter((c) => c.rank === rank)).toHaveLength(8)
    }
  })

  it('cada naipe com cada valor aparece exatamente duas vezes', () => {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        expect(deck.filter((c) => c.suit === suit && c.rank === rank)).toHaveLength(2)
      }
    }
  })
})

describe('embaralhamento', () => {
  const byId = (a: Card, b: Card) => a.id.localeCompare(b.id)

  it('devolve uma permutação das mesmas cartas', () => {
    const deck = buildDeck()
    const shuffled = shuffle(deck, createSeededRng(42))
    expect(shuffled).toHaveLength(deck.length)
    expect([...shuffled].sort(byId)).toEqual([...deck].sort(byId))
  })

  it('é sempre igual para a mesma semente', () => {
    const first = shuffle(buildDeck(), createSeededRng(42))
    const second = shuffle(buildDeck(), createSeededRng(42))
    expect(first).toEqual(second)
  })

  it('muda quando a semente muda', () => {
    const first = shuffle(buildDeck(), createSeededRng(1))
    const second = shuffle(buildDeck(), createSeededRng(2))
    expect(first).not.toEqual(second)
  })

  it('não embaralha de verdade com poucas trocas', () => {
    // Com 104 cartas, um embaralhamento honesto deixa quase todas fora do lugar.
    const deck = buildDeck()
    const shuffled = shuffle(deck, createSeededRng(99))
    const inPlace = shuffled.filter((c, index) => c.id === deck[index].id)
    expect(inPlace.length).toBeLessThan(8)
  })

  it('não modifica a lista recebida', () => {
    const deck = buildDeck()
    const copy = [...deck]
    shuffle(deck, createSeededRng(3))
    expect(deck).toEqual(copy)
  })
})

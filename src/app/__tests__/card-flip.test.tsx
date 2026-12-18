// @vitest-environment jsdom
// A virada cartoon das revelações: a transição oculta → conhecida na mão toca
// o flip uma vez e assenta na carta parada; carta já conhecida na montagem não
// vira nada; a carta virada do monte e o topo do descarte nascem em cena de
// flip; quem não virou continua vendo só o verso.
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ViewSlot } from '../../engine'
import { card } from '../../engine/__tests__/helpers'
import { FlipReveal, FLIP_TOTAL_MS } from '../components/Card'
import { Hand } from '../components/Hand'
import { Piles } from '../components/Piles'

const aceOfSpades = card('A', 'spades')
const twoOfHearts = card('2', 'hearts')

const allHidden: ViewSlot[] = [{ kind: 'hidden' }, { kind: 'hidden' }, { kind: 'hidden' }, { kind: 'hidden' }]

const firstKnown: ViewSlot[] = [
  { kind: 'known', card: aceOfSpades },
  { kind: 'hidden' },
  { kind: 'hidden' },
  { kind: 'hidden' },
]

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  // O Vitest roda sem globais: sem cleanup, a tela de um teste atrapalha o
  // seguinte (mesma regra dos testes online).
  cleanup()
  vi.useRealTimers()
})

test('carta oculta que se torna conhecida toca a virada uma vez e assenta', () => {
  const { rerender } = render(<Hand hand={allHidden} mode="hidden" onSelect={() => {}} />)
  expect(document.querySelector('.flip-card')).toBeNull()

  rerender(<Hand hand={firstKnown} mode="hidden" onSelect={() => {}} />)
  // Em cena de flip, a frente já está na tela (a carta agora pode ser vista)…
  expect(document.querySelector('.flip-card')).not.toBeNull()
  expect(document.querySelector('[data-card-id]')).not.toBeNull()

  // …e depois do pop inteiro a cena dá lugar à carta parada, sem virar de novo.
  act(() => vi.advanceTimersByTime(FLIP_TOTAL_MS + 10))
  expect(document.querySelector('.flip-card')).toBeNull()
  expect(document.querySelector('[data-card-id]')).not.toBeNull()

  rerender(<Hand hand={firstKnown} mode="none" onSelect={() => {}} />)
  expect(document.querySelector('.flip-card')).toBeNull()
})

test('carta já conhecida na montagem não toca virada', () => {
  render(
    <Hand
      hand={[{ kind: 'known', card: aceOfSpades }, { kind: 'known', card: twoOfHearts }, { kind: 'hidden' }, { kind: 'hidden' }]}
      mode="any"
      onSelect={() => {}}
    />,
  )
  expect(document.querySelector('.flip-card')).toBeNull()
  expect(document.querySelectorAll('[data-card-id]')).toHaveLength(2)
})

test('a carta virada do monte entra em cena de flip com o destaque ouro', () => {
  const { rerender } = render(
    <Piles
      drawCount={10}
      discardTop={null}
      discardCount={0}
      flipped={null}
      flippedHidden
      onDraw={undefined}
    />,
  )
  // Quem não virou vê só o verso marcado — sem flip e sem carta nenhuma.
  expect(document.querySelector('.flip-card')).toBeNull()
  expect(document.querySelector('[data-card-id]')).toBeNull()
  expect(document.querySelector('.outline-gold')).not.toBeNull()

  rerender(
    <Piles
      drawCount={10}
      discardTop={null}
      discardCount={0}
      flipped={aceOfSpades}
      flippedHidden={false}
      onDraw={undefined}
    />,
  )
  expect(document.querySelector('.flip-card')).not.toBeNull()
  expect(document.querySelector('[data-card-id]')).not.toBeNull()
})

test('topo do descarte pousa de face para cima em cena de flip', () => {
  render(
    <Piles
      drawCount={10}
      discardTop={twoOfHearts}
      discardCount={3}
      flipped={null}
      flippedHidden={false}
      onDraw={undefined}
    />,
  )
  expect(document.querySelector('.flip-card')).not.toBeNull()
  expect(document.querySelector('[data-card-id]')).not.toBeNull()
})

test('FlipReveal escalona a virada pelo atraso pedido', () => {
  render(<FlipReveal card={aceOfSpades} delay={220} />)
  expect(document.querySelector('.flip-card')).not.toBeNull()
  // O atraso vai como variável CSS na cena inteira: o flip e a estrela leem
  // dela (a estrela soma o próprio atraso de cauda).
  expect(document.querySelector('[style*="--flip-delay"]')).not.toBeNull()
  expect(
    document.querySelector<HTMLElement>('[style*="--flip-delay"]')?.style.getPropertyValue('--flip-delay'),
  ).toBe('220ms')
})

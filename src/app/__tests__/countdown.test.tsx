// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { TEXT } from '../../i18n/pt-BR'
import { Countdown } from '../components/Countdown'

afterEach(() => cleanup())

describe('cronômetro do turno', () => {
  it('com tempo, conta mudo para leitores de tela', () => {
    render(
      <Countdown deadline={{ playerId: 'p1', endsAt: 1_030_000, serverNow: 1_000_000 }} />,
    )
    expect(screen.getByRole('timer')).toHaveTextContent(TEXT.table.timeLeft(30))
  })

  it('zerado, anuncia o esgotado em vez de sumir em silêncio', () => {
    render(
      <Countdown deadline={{ playerId: 'p1', endsAt: 1_000_000, serverNow: 1_000_000 }} />,
    )
    expect(screen.getByRole('status')).toHaveTextContent(TEXT.table.timeExpired)
  })
})

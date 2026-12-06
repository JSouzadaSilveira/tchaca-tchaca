// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GAME_NAME, TEXT } from '../../i18n/pt-BR'
import { MenuScreen } from '../screens/MenuScreen'

afterEach(() => cleanup())

describe('menu principal', () => {
  it('os dois caminhos do menu chamam o callback do seu lado', async () => {
    const user = userEvent.setup()
    const onLocal = vi.fn()
    const onOnline = vi.fn()
    render(<MenuScreen onLocal={onLocal} onOnline={onOnline} />)

    await user.click(screen.getByRole('button', { name: TEXT.menu.sameDevice.title }))
    expect(onLocal).toHaveBeenCalledTimes(1)
    expect(onOnline).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: TEXT.menu.online.title }))
    expect(onOnline).toHaveBeenCalledTimes(1)
  })

  it('apresenta o jogo: nome, tagline e a fita de destaque', () => {
    render(<MenuScreen onLocal={() => {}} onOnline={() => {}} />)
    expect(screen.getByRole('heading', { name: GAME_NAME })).toBeInTheDocument()
    expect(screen.getByText(TEXT.menu.tagline)).toBeInTheDocument()
    expect(screen.getByText(TEXT.menu.play)).toBeInTheDocument()
  })
})

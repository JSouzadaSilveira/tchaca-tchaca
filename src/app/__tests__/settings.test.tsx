// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { TEXT } from '../../i18n/pt-BR'
import { SettingsCorner } from '../components/SettingsModal'
import { SettingsProvider } from '../settings/context'
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../settings/store'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('preferências do jogador', () => {
  it('carrega padrões quando o storage está vazio ou inválido e persiste alterações', () => {
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)

    localStorage.setItem('tchaca-settings:v1', '{invalido')
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)

    saveSettings({ name: '', turnSound: false, blastAnimation: true })
    expect(loadSettings()).toEqual({ name: '', turnSound: false, blastAnimation: true })
  })

  it('o botão no canto inferior direito abre o modal e alterna o som da vez', async () => {
    const user = userEvent.setup()
    render(
      <SettingsProvider>
        <SettingsCorner />
      </SettingsProvider>,
    )

    await user.click(screen.getByRole('button', { name: TEXT.settings.open }))
    const dialog = screen.getByRole('dialog', { name: TEXT.settings.title })
    expect(dialog).toBeInTheDocument()

    const toggle = screen.getByRole('switch', { name: TEXT.settings.turnSound })
    expect(toggle).toHaveAttribute('aria-checked', 'true')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(loadSettings().turnSound).toBe(false)

    await user.click(screen.getByRole('button', { name: TEXT.rules.close }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('o interruptor da explosão do tchaca alterna e persiste', async () => {
    const user = userEvent.setup()
    render(
      <SettingsProvider>
        <SettingsCorner />
      </SettingsProvider>,
    )

    await user.click(screen.getByRole('button', { name: TEXT.settings.open }))
    const toggle = screen.getByRole('switch', { name: TEXT.settings.blastAnimation })
    expect(toggle).toHaveAttribute('aria-checked', 'true')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(loadSettings().blastAnimation).toBe(false)
  })

  it('o nome digitado no modal fica guardado no aparelho', async () => {
    const user = userEvent.setup()
    render(
      <SettingsProvider>
        <SettingsCorner />
      </SettingsProvider>,
    )

    await user.click(screen.getByRole('button', { name: TEXT.settings.open }))
    await user.type(screen.getByLabelText(TEXT.settings.playerName), 'Ana')

    expect(loadSettings().name).toBe('Ana')
  })
})

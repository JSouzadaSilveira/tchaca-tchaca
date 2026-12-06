// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Modal } from '../components/RulesModal'

// O Vitest roda sem globais: sem isto, a tela de um teste atrapalha o seguinte.
afterEach(() => cleanup())

/** Um gatilho que abre o diálogo, como toda tela faz. */
function DialogHost({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir
      </button>
      {open && (
        <Modal
          title="Janela"
          onClose={() => {
            setOpen(false)
            onClose()
          }}
        >
          <button type="button">Dentro</button>
        </Modal>
      )}
    </>
  )
}

describe('Modal', () => {
  it('o foco entra no Fechar, cicla com Tab e volta a quem abriu', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<DialogHost onClose={onClose} />)

    const opener = screen.getByRole('button', { name: 'Abrir' })
    await user.click(opener)

    expect(screen.getByRole('dialog', { name: 'Janela' })).toBeInTheDocument()
    // Foco inicial: o botão de fechar.
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus()

    // Ordem do DOM: Fechar → Dentro → volta para Fechar (Tab preso no diálogo).
    await user.tab()
    expect(screen.getByRole('button', { name: 'Dentro' })).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus()

    // Shift+Tab no primeiro elemento recua para o último.
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Dentro' })).toHaveFocus()
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onClose).toHaveBeenCalledTimes(1)
    // O foco voltou ao gatilho.
    expect(opener).toHaveFocus()
  })

  it('Tab de um elemento de fora do diálogo volta para dentro', async () => {
    const user = userEvent.setup()
    render(<DialogHost onClose={() => {}} />)

    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    // O foco foi roubado do diálogo (simulando um tab estranho): volta ao primeiro.
    ;(screen.getByRole('button', { name: 'Abrir' }) as HTMLButtonElement).focus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus()
  })
})

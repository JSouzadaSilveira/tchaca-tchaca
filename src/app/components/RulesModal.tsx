// Janela de regras, aberta de qualquer tela.
import { useEffect, useRef, type ReactNode } from 'react'
import { RULES, TEXT } from '../../i18n/pt-BR'

interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
}

/** O que pode receber foco dentro do diálogo, na ordem do DOM. */
const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'

export function Modal({ title, onClose, children }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)

  // Esc fecha; Tab fica preso ao diálogo. O foco começa no botão de fechar e
  // volta, ao desmontar, para quem abriu — o mínimo que um diálogo pede.
  useEffect(() => {
    openerRef.current = document.activeElement as HTMLElement | null
    closeButtonRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const container = dialogRef.current
      if (!container) return
      const focusables = container.querySelectorAll<HTMLElement>(FOCUSABLE)
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement
      const inside = active instanceof Node && container.contains(active)
      if (!inside) {
        event.preventDefault()
        first.focus()
      } else if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      openerRef.current?.focus()
    }
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-6"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="panel max-h-[85dvh] w-full max-w-xl overflow-y-auto rounded-b-none bg-felt-deep sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="mb-3 flex items-center justify-between gap-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <button
            ref={closeButtonRef}
            type="button"
            className="btn btn-quiet px-3 py-1"
            onClick={onClose}
          >
            {TEXT.rules.close}
          </button>
        </header>
        {children}
      </div>
    </div>
  )
}

export function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={TEXT.rules.title} onClose={onClose}>
      <div className="flex flex-col gap-3">
        {RULES.map((section) => (
          <section key={section.title}>
            <h3 className="font-bold">{section.title}</h3>
            <p className="text-sm text-cream-muted">{section.text}</p>
            {section.items && (
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-cream-muted">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </Modal>
  )
}

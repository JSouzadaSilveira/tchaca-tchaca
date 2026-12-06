// Aviso flutuante: entra deslizando do topo, fica um tempo e sai com
// animação. Para mensagens de contexto que não precisam ficar na tela para
// sempre — o conteúdo que vale continuamente mora fora daqui.
import { useEffect, useState, type ReactNode } from 'react'
import { TEXT } from '../../i18n/pt-BR'

interface FloatingNoticeProps {
  title: string
  children?: ReactNode
  /** Quanto tempo fica visível antes de sair. Por padrão, 6 segundos. */
  duration?: number
}

export function FloatingNotice({ title, children, duration = 6000 }: FloatingNoticeProps) {
  // 'show' → 'hide' (animação de saída) → 'gone' (desmonta).
  const [phase, setPhase] = useState<'show' | 'hide' | 'gone'>('show')

  useEffect(() => {
    const exit = setTimeout(() => setPhase('hide'), duration)
    const unmount = setTimeout(() => setPhase('gone'), duration + 300)
    return () => {
      clearTimeout(exit)
      clearTimeout(unmount)
    }
  }, [duration])

  if (phase === 'gone') return null

  return (
    // O wrapper segura o posicionamento; o animado só sobe e desce, para os
    // dois transforms não brigar.
    <div className="pointer-events-none fixed inset-x-0 top-20 z-30 flex justify-center px-4">
      <div
        role="status"
        aria-live="polite"
        className={`panel pointer-events-auto relative w-full max-w-md shadow-xl ${phase === 'hide' ? 'toast-out' : 'toast-in'}`}
      >
        <button
          type="button"
          aria-label={TEXT.rules.close}
          onClick={() => setPhase('hide')}
          className="absolute right-2 top-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-cream/30 bg-white/10 text-base font-bold text-cream transition duration-150 hover:bg-white/20 active:scale-95"
        >
          ×
        </button>
        <h2 className="font-display pr-8 text-lg font-black uppercase">{title}</h2>
        {children}
      </div>
    </div>
  )
}

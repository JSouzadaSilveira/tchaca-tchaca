// Peças do visual cartoon: a fita de destaque, o divisor "OU" e os ícones dos
// caminhos do menu. Tudo desenhado à mão em CSS/SVG, sem dependência nova.
import type { ReactNode } from 'react'
import { TEXT } from '../../i18n/pt-BR'

interface RibbonProps {
  children: ReactNode
  /** Coordenadas sobre o painel (ex.: "-top-7 left-1/2 -translate-x-1/2"). */
  className?: string
}

/** Fita com caudas, para o topo dos painéis de creme. Sempre absoluta: quem
 * usa passa as coordenadas. */
export function Ribbon({ children, className }: RibbonProps) {
  return <span className={`ribbon absolute ${className ?? ''}`}>{children}</span>
}

/**
 * O "OU" entre os dois caminhos: linha + círculo. Em telas estreitas o divisor
 * é horizontal (os caminhos empilham); em sm+ é vertical, como no Gartic.
 */
export function OuDivider() {
  return (
    <div className="flex items-center justify-center gap-3 sm:flex-col" aria-hidden="true">
      <span className="h-px w-full bg-card-ink/25 sm:h-full sm:w-px" />
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-4 border-card-ink bg-cream font-display text-sm font-black text-card-ink">
        {TEXT.menu.or}
      </span>
      <span className="h-px w-full bg-card-ink/25 sm:h-full sm:w-px" />
    </div>
  )
}

/** Leque de duas cartas, para o caminho do mesmo aparelho. */
export function CardsIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <rect x="3" y="6" width="9" height="14" rx="2" transform="rotate(-12 7.5 13)" opacity=".55" />
      <rect x="11" y="4" width="9" height="14" rx="2" transform="rotate(8 15.5 11)" />
    </svg>
  )
}

/** Sinal de rede, para o caminho online. */
export function OnlineIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
    >
      <path d="M4 9.5C8.5 5 15.5 5 20 9.5" />
      <path d="M7 13c3-3 7-3 10 0" />
      <circle cx="12" cy="17.5" r="1.6" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Troféu, para a aba do placar lateral. */
export function TrophyIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <path d="M7 3h10v2h4v3a4 4 0 0 1-4 4h-.35a5.5 5.5 0 0 1-3.15 3.44V18h2.5a1 1 0 0 1 1 1v2h-12v-2a1 1 0 0 1 1-1H10.5v-2.56A5.5 5.5 0 0 1 7.35 12H7a4 4 0 0 1-4-4V5h4V3zm-2 4v1a2 2 0 0 0 2 2V7H5zm14 0h-2v3a2 2 0 0 0 2-2V7z" />
    </svg>
  )
}

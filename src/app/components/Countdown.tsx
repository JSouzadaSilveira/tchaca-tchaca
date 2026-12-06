// Cronômetro do turno. O prazo vem do relógio do servidor: o restante é
// calculado contra `serverNow` (imune à diferença de relógio entre as
// máquinas) e depois só decresce 1 s por tique, por conta do cliente.
import { useEffect, useState } from 'react'
import { TEXT } from '../../i18n/pt-BR'
import type { TurnDeadline } from '../../protocol/messages'

/** Identidade do prazo corrente: muda quando chega sync de vez/turno novo. */
function prazoId(deadline: TurnDeadline | null): string | null {
  if (!deadline) return null
  return `${deadline.playerId}:${deadline.endsAt}`
}

/** Segundos restantes no instante do sync, ancorados no relógio do servidor. */
function restante(deadline: TurnDeadline | null): number {
  if (!deadline) return 0
  return Math.max(0, Math.ceil((deadline.endsAt - deadline.serverNow) / 1000))
}

export function Countdown({ deadline }: { deadline: TurnDeadline | null }) {
  const atual = prazoId(deadline)
  // Reset durante o render (padrão do React para estado derivado de props):
  // sync novo zera os segundos já decorridos, sem efeito nem cascata extra.
  const [contado, setContado] = useState(atual)
  const [decorrido, setDecorrido] = useState(0)
  if (atual !== contado) {
    setContado(atual)
    setDecorrido(0)
  }

  // O relógio local é sistema externo: um tique por segundo enquanto há prazo.
  useEffect(() => {
    const timer = setInterval(() => setDecorrido((current) => current + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  if (!deadline) return null
  const left = Math.max(0, restante(deadline) - decorrido)
  // Zerou: em vez de sumir em silêncio, o esgotamento fica anunciado até o
  // próximo sync trocar o prazo (o pulo em si continua chegando pelo sync).
  if (left <= 0) {
    return (
      <p
        className="danger-pulse text-sm font-semibold text-danger"
        role="status"
        aria-live="polite"
      >
        {TEXT.table.timeExpired}
      </p>
    )
  }
  return (
    <p className="text-sm font-semibold text-cream-muted" role="timer" aria-live="off">
      {TEXT.table.timeLeft(left)}
    </p>
  )
}

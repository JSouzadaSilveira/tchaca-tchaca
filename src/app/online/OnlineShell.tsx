// Roteamento do modo online: lobby, sala esperando ou mesa.
// A troca é por estado do provider, sem rota: o que decide é o que o servidor
// já confirmou (sala entrou? partida começou?).
import { type ReactNode } from 'react'
import { TEXT } from '../../i18n/pt-BR'
import { LobbyScreen } from './LobbyScreen'
import { OnlineGameShell } from './OnlineGameShell'
import { RoomScreen } from './RoomScreen'
import { useOnline } from './online-context'

interface OnlineShellProps {
  /** Volta ao modo local (tela de configuração). */
  onExit: () => void
}

export function OnlineShell({ onExit }: OnlineShellProps) {
  const { room, game, error, dismissError } = useOnline()

  let screen: ReactNode
  if (game) screen = <OnlineGameShell />
  else if (room) screen = <RoomScreen />
  else screen = <LobbyScreen onExit={onExit} />

  return (
    <>
      {/* A recusa do servidor aparece em qualquer tela: vale no lobby e na mesa. */}
      {error && (
        <div
          role="alert"
          className="sticky top-0 z-40 flex items-center justify-between gap-3 bg-danger px-4 py-2 text-sm font-semibold"
        >
          <span>{TEXT.online.errors[error]}</span>
          <button
            type="button"
            className="cursor-pointer rounded px-2 py-1 font-bold text-cream underline"
            onClick={dismissError}
          >
            {TEXT.rules.close}
          </button>
        </div>
      )}
      {screen}
    </>
  )
}

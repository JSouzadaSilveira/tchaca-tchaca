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
      {/* A recusa do servidor aparece em qualquer tela: flutuante (rodapé no
          celular, canto superior direito no desktop), para não empurrar o
          conteúdo da mesa nem cobrir o cabeçalho. */}
      {error && (
        <div className="fixed inset-x-3 bottom-3 z-40 sm:inset-x-auto sm:bottom-auto sm:top-3 sm:right-3 sm:w-96">
          <div
            role="alert"
            className="sticker flex items-start justify-between gap-3 rounded-xl bg-danger px-4 py-3 text-sm font-semibold text-cream"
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
        </div>
      )}
      {/* Landmark único: o conteúdo do jogo é o main da página. */}
      <main>{screen}</main>
    </>
  )
}

// Entrada da aplicação: o jogo é online — o lobby pede o nome do jogador e
// oferece criar ou entrar em sala; a partida roda inteira no servidor.
import { ErrorBoundary } from './app/components/ErrorBoundary'
import { SettingsCorner } from './app/components/SettingsModal'
import { OnlineProvider } from './app/online/OnlineProvider'
import { OnlineShell } from './app/online/OnlineShell'
import { SettingsProvider } from './app/settings-context'

export default function App() {
  return (
    <SettingsProvider>
      {/* A reconexão é do provider; o "recomeçar" daqui recarrega a página. */}
      <ErrorBoundary onReset={() => window.location.reload()}>
        <OnlineProvider>
          <OnlineShell />
        </OnlineProvider>
      </ErrorBoundary>
      <SettingsCorner />
    </SettingsProvider>
  )
}

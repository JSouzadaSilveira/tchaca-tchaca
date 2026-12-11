// Entrada da aplicação: o menu principal escolhe o modo, e cada modo cuida da
// própria entrada — o setup local (nomes, limite) ou o lobby online (nome,
// criar/entrar). Uma partida local em curso sobrepõe o modo, como antes.
import { useState } from 'react'
import { ErrorBoundary } from './app/components/ErrorBoundary'
import { SettingsCorner } from './app/components/SettingsModal'
import { GameProvider } from './app/GameProvider'
import { HotSeatShell } from './app/HotSeatShell'
import { OnlineProvider } from './app/online/OnlineProvider'
import { OnlineShell } from './app/online/OnlineShell'
import { MenuScreen } from './app/screens/MenuScreen'
import { SetupScreen, type SetupDefaults } from './app/screens/SetupScreen'
import { SettingsProvider } from './app/settings-context'
import { loadSetup, saveSetup } from './app/setup-store'
import { createGame, type GameConfig, type GameState } from './engine'

interface Session {
  config: GameConfig
  initialState: GameState
}

const FIRST_SETUP: SetupDefaults = { names: [], scoreLimit: 50 }

type Mode = 'local' | 'online' | null

function AppContent() {
  const [session, setSession] = useState<Session | null>(null)
  // Os defaults da última partida vêm do aparelho; falha de storage devolve o
  // setup zerado, que é um começo válido.
  const [defaults, setDefaults] = useState<SetupDefaults>(() => loadSetup() ?? FIRST_SETUP)
  // O menu é a entrada; escolher um caminho abre a tela dele, e voltar limpa.
  const [mode, setMode] = useState<Mode>(null)

  const backToMenu = () => setMode(null)

  if (!session && mode === null) {
    return (
      <MenuScreen
        onLocal={() => setMode('local')}
        onOnline={() => setMode('online')}
      />
    )
  }

  if (mode === 'online' && !session) {
    return (
      <ErrorBoundary onReset={backToMenu}>
        <OnlineProvider>
          <OnlineShell onExit={backToMenu} />
        </OnlineProvider>
      </ErrorBoundary>
    )
  }

  if (!session) {
    return (
      <SetupScreen
        defaults={defaults}
        onBack={backToMenu}
        onStart={(config) => {
          // A próxima configuração já vem com os mesmos nomes e o mesmo limite —
          // em memória (para "jogar de novo") e no aparelho (para depois de
          // recarregar; o que falhar aqui não impede a partida de começar).
          const next: SetupDefaults = {
            names: config.players.map((player) => player.name),
            scoreLimit: config.scoreLimit,
          }
          setDefaults(next)
          saveSetup(next)
          setSession({ config, initialState: createGame(config) })
        }}
      />
    )
  }

  // Voltar à configuração monta tudo de novo, com o aparelho sem dono.
  const backToSetupLocal = () => {
    setSession(null)
    setMode('local')
  }

  return (
    <ErrorBoundary onReset={backToSetupLocal}>
      <GameProvider initialState={session.initialState}>
        <HotSeatShell onRestart={backToSetupLocal} />
      </GameProvider>
    </ErrorBoundary>
  )
}

export default function App() {
  return (
    <SettingsProvider>
      <AppContent />
      <SettingsCorner />
    </SettingsProvider>
  )
}

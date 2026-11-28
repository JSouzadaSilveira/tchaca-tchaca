// Entrada da aplicação: tela de configuração ou a partida no mesmo aparelho.
import { useState } from 'react'
import { ErrorBoundary } from './app/components/ErrorBoundary'
import { GameProvider } from './app/GameProvider'
import { HotSeatShell } from './app/HotSeatShell'
import { SetupScreen, type SetupDefaults } from './app/screens/SetupScreen'
import { createGame, type GameConfig, type GameState } from './engine'

interface Session {
  config: GameConfig
  initialState: GameState
}

const FIRST_SETUP: SetupDefaults = { names: [], scoreLimit: 50 }

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [defaults, setDefaults] = useState<SetupDefaults>(FIRST_SETUP)

  if (!session) {
    return (
      <SetupScreen
        defaults={defaults}
        onStart={(config) => {
          // A próxima configuração já vem com os mesmos nomes e o mesmo limite.
          setDefaults({
            names: config.players.map((player) => player.name),
            scoreLimit: config.scoreLimit,
          })
          setSession({ config, initialState: createGame(config) })
        }}
      />
    )
  }

  // Voltar à configuração monta tudo de novo, com o aparelho sem dono.
  const backToSetup = () => setSession(null)

  return (
    <ErrorBoundary onReset={backToSetup}>
      <GameProvider initialState={session.initialState}>
        <HotSeatShell onRestart={backToSetup} />
      </GameProvider>
    </ErrorBoundary>
  )
}

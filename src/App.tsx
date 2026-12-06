// Entrada da aplicação: partida no mesmo aparelho ou o modo online.
// O modo online é alcançado por um botão na tela de configuração e nunca é
// imposto: sem ele, o fluxo local continua começando direto no setup.
import { useState } from 'react'
import { ErrorBoundary } from './app/components/ErrorBoundary'
import { GameProvider } from './app/GameProvider'
import { HotSeatShell } from './app/HotSeatShell'
import { OnlineProvider } from './app/online/OnlineProvider'
import { OnlineShell } from './app/online/OnlineShell'
import { SetupScreen, type SetupDefaults } from './app/screens/SetupScreen'
import { loadSetup, saveSetup } from './app/setup-store'
import { createGame, type GameConfig, type GameState } from './engine'

interface Session {
  config: GameConfig
  initialState: GameState
}

const FIRST_SETUP: SetupDefaults = { names: [], scoreLimit: 50 }

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  // Os defaults da última partida vêm do aparelho; falha de storage devolve o
  // setup zerado, que é um começo válido.
  const [defaults, setDefaults] = useState<SetupDefaults>(() => loadSetup() ?? FIRST_SETUP)
  // O modo online só existe a partir do setup; sair dele volta ao setup.
  const [online, setOnline] = useState(false)

  const backToSetup = () => setOnline(false)

  if (online && !session) {
    return (
      <ErrorBoundary onReset={backToSetup}>
        <OnlineProvider>
          <OnlineShell onExit={backToSetup} />
        </OnlineProvider>
      </ErrorBoundary>
    )
  }

  if (!session) {
    return (
      <SetupScreen
        defaults={defaults}
        onOnline={() => setOnline(true)}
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
  const backToSetupLocal = () => setSession(null)

  return (
    <ErrorBoundary onReset={backToSetupLocal}>
      <GameProvider initialState={session.initialState}>
        <HotSeatShell onRestart={backToSetupLocal} />
      </GameProvider>
    </ErrorBoundary>
  )
}

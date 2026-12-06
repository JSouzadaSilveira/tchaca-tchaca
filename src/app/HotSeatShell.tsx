// Decide qual tela mostrar no modo "mesmo aparelho".
//
// A regra de privacidade fica toda aqui e em GameProvider: as cartas só aparecem
// para quem confirmou que está com o aparelho e é quem deve olhar as cartas
// (olhada inicial) ou jogar. Nos demais momentos, e até o resultado da rodada
// ser aberto, só aparece a tela de passar o aparelho, que não tem nenhuma carta.
import { useGame } from './game-context'
import { GameOverScreen } from './screens/GameOverScreen'
import { LookScreen } from './screens/LookScreen'
import { PassDeviceScreen } from './screens/PassDeviceScreen'
import { RoundSummaryScreen } from './screens/RoundSummaryScreen'
import { TableScreen } from './screens/TableScreen'

interface HotSeatShellProps {
  onRestart: () => void
}

export function HotSeatShell({ onRestart }: HotSeatShellProps) {
  const { view, table, resultOpen } = useGame()

  const finished = table.phase === 'round-over' || table.phase === 'game-over'
  return (
    // Landmark único: o conteúdo do jogo é o main da página.
    <main>
      {finished ? (
        !resultOpen ? (
          <PassDeviceScreen />
        ) : table.phase === 'game-over' ? (
          <GameOverScreen onRestart={onRestart} />
        ) : (
          <RoundSummaryScreen />
        )
      ) : !view ? (
        <PassDeviceScreen />
      ) : view.phase === 'setup' ? (
        // A olhada inicial tem tela própria, para não parecer um turno.
        <LookScreen onExitGame={onRestart} />
      ) : (
        // A fase como chave remonta a mesa a cada mudança, o que limpa as escolhas
        // do turno (carta sendo escolhida, confirmação do tchaca-tchaca).
        <TableScreen key={view.phase} onExitGame={onRestart} />
      )}
    </main>
  )
}

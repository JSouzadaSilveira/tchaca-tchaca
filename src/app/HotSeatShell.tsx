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
  if (finished) {
    if (!resultOpen) return <PassDeviceScreen />
    return table.phase === 'game-over' ? (
      <GameOverScreen onRestart={onRestart} />
    ) : (
      <RoundSummaryScreen />
    )
  }

  if (!view) return <PassDeviceScreen />

  // A olhada inicial tem tela própria, para não parecer um turno.
  if (view.phase === 'setup') return <LookScreen />

  // A fase como chave remonta a mesa a cada mudança, o que limpa as escolhas
  // do turno (carta sendo escolhida, confirmação do tchaca-tchaca).
  return <TableScreen key={view.phase} />
}

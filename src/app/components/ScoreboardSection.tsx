// O placar em duas variantes, escolhidas por CSS puro — sem matchMedia, sem
// JS de breakpoint:
//
// - abaixo de `lg`: uma faixa compacta de uma linha que é ela mesma o botão e
//   abre o placar completo num bottom-sheet (o Modal já é `items-end` no
//   celular);
// - em `lg+`: o bloco inline completo, com a tabela jogadores × rodadas.
//
// A exceção de design é a PassDeviceScreen, que mantém o placar inline em todo
// tamanho: aquela tela existe para ser lida de longe.
import { useState } from 'react'
import { TEXT } from '../../i18n/pt-BR'
import { useGame } from '../game-context'
import { Modal } from './RulesModal'
import { Scoreboard } from './Scoreboard'
import { ScoreHistoryTable } from './ScoreHistoryTable'

export function ScoreboardSection() {
  const { table, view } = useGame()
  const [open, setOpen] = useState(false)

  const meId = view?.me.id ?? null
  const myScore = table.players.find((player) => player.id === meId)?.score
  const lowest = Math.min(...table.players.map((player) => player.score))
  const missing = Math.max(table.scoreLimit - lowest, 0)
  const winnerName =
    table.phase === 'game-over' && table.winnerIds[0]
      ? table.players.find((player) => player.id === table.winnerIds[0])?.name
      : null

  return (
    <>
      {/* Faixa do celular: um botão de linha única, sem lista dentro — a lista
          só existe no sheet e na variante larga, para o placar nunca duplicar. */}
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="panel w-full cursor-pointer py-3 text-left transition duration-150 hover:bg-felt-deep/80 active:scale-[0.99] lg:hidden"
      >
        <span className="sr-only">{TEXT.scoreboard.bandOpen}</span>
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-bold">{TEXT.table.standings}</span>
          {myScore !== undefined && (
            <span className="text-sm tabular-nums">
              {TEXT.scoreboard.you}: {myScore}
            </span>
          )}
          <span className="text-sm text-cream-muted tabular-nums">
            {winnerName
              ? TEXT.gameOver.wins(winnerName)
              : TEXT.scoreboard.toLimit(missing, table.scoreLimit)}
          </span>
        </span>
      </button>

      {/* Bloco completo em tela larga. */}
      <div className="hidden flex-col gap-3 lg:flex">
        <Scoreboard />
        <section aria-label={TEXT.scoreboard.historyTitle}>
          <h3 className="text-sm font-semibold text-cream-muted">
            {TEXT.scoreboard.historyTitle}
          </h3>
          <ScoreHistoryTable history={table.history} players={table.players} />
        </section>
      </div>

      {/* O sheet, em qualquer tamanho que a faixa atenda. */}
      {open && (
        <Modal title={TEXT.table.standings} onClose={() => setOpen(false)}>
          <div className="flex flex-col gap-4">
            <Scoreboard />
            {/* O cabeçalho do sheet carrega a trama do verso: a textura do jogo. */}
            <section aria-label={TEXT.scoreboard.historyTitle}>
              <h3 className="trama -mx-2 rounded-lg px-2 py-1.5 font-bold">
                {TEXT.scoreboard.historyTitle}
              </h3>
              <ScoreHistoryTable history={table.history} players={table.players} />
            </section>
          </div>
        </Modal>
      )}
    </>
  )
}

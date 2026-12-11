// O placar lateral: um leaderboard (menos pontos em primeiro) que entra
// deslizando da direita, controlado por uma aba fixa na borda. Fechada, a aba
// continua informando — mostra o líder da partida em tempo real.
import { useEffect, useRef, useState } from 'react'
import { TEXT } from '../../i18n/pt-BR'
import { useGame } from '../game-context'
import { playerName } from '../players'
import { Scoreboard } from './Scoreboard'
import { ScoreHistoryTable } from './ScoreHistoryTable'
import { TrophyIcon } from './cartoon'

interface ScoreboardDrawerProps {
  /** Quando true, o botão fica no fluxo do cabeçalho em vez de flutuar na borda. */
  inline?: boolean
}

export function ScoreboardDrawer({ inline = false }: ScoreboardDrawerProps) {
  const { table } = useGame()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!open) return
    const onMouseDown = (event: MouseEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (drawerRef.current?.contains(target)) return
      if (triggerRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [open])

  const ranked = [...table.players].sort((first, second) => first.score - second.score)
  const leader = ranked[0]
  const winnerName =
    table.phase === 'game-over' && table.winnerIds[0]
      ? playerName(table.players, table.winnerIds[0])
      : null

  return (
    <>
      {(inline || !open) && (
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="true"
          aria-expanded={open}
          aria-label={TEXT.scoreboard.open}
          onClick={() => setOpen((current) => !current)}
          className={
            inline
              ? 'btn btn-ghost max-w-52 gap-2 px-3 py-1 text-sm'
              : 'btn btn-ghost fixed right-3 top-20 z-40 max-w-64 gap-2 px-3 py-2 text-sm'
          }
        >
          <TrophyIcon className="h-5 w-5 shrink-0 text-gold-dark" />
          {/* A aba nunca fica muda: o líder (ou o vencedor) aparece nela. */}
          <span className="truncate tabular-nums">
            {winnerName ?? (leader ? TEXT.scoreboard.tabLeader(leader.name, leader.score) : '')}
          </span>
        </button>
      )}

      {open && (
        <aside
          ref={drawerRef}
          aria-label={TEXT.table.standings}
          className="panel slide-in fixed bottom-3 right-3 top-20 z-40 flex w-80 max-w-[85vw] flex-col gap-3 overflow-y-auto rounded-3xl"
        >
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-black uppercase">{TEXT.table.standings}</h2>
            <button
              type="button"
              aria-label={TEXT.scoreboard.close}
              onClick={() => setOpen(false)}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-card-ink bg-white text-lg font-bold text-card-ink transition duration-150 hover:bg-cream active:translate-y-0.5"
            >
              ×
            </button>
          </header>

          <Scoreboard />

          <section aria-label={TEXT.scoreboard.historyTitle} className="flex flex-col gap-1">
            {/* A trama branca some no creme: o título leva só a cor herdada. */}
            <h3 className="-mx-2 rounded-lg px-2 py-1.5 text-sm font-semibold text-card-ink/70">
              {TEXT.scoreboard.historyTitle}
            </h3>
            <ScoreHistoryTable history={table.history} players={table.players} />
          </section>
        </aside>
      )}
    </>
  )
}

// Tela da olhada inicial no modo online. Todos olham ao mesmo tempo: cada um
// vê 2 das próprias cartas e conclui a própria olhada; a rodada começa quando
// o último conclui.
import { useState } from 'react'
import { TEXT } from '../../i18n/pt-BR'
import { CardFace } from '../components/Card'
import { Countdown } from '../components/Countdown'
import { GameHeader } from '../components/GameHeader'
import { Hand } from '../components/Hand'
import { FloatingNotice } from '../components/FloatingNotice'
import { RulesModal } from '../components/RulesModal'
import { ScoreboardDrawer } from '../components/ScoreboardDrawer'
import { useGame } from '../game-context'

export function LookScreenOnline() {
  const { view, table, send, turnDeadline } = useGame()
  const [rulesOpen, setRulesOpen] = useState(false)

  if (!view || !table.look) return null

  const { me } = view
  const setupPeeksLeft = me.setupPeeksLeft
  const done = setupPeeksLeft === 0
  // O servidor é quem sabe: o botão só existe quando o `setup-done` é legal.
  const canFinish = view.legal.some((action) => action.type === 'setup-done')
  const prompt = done
    ? TEXT.look.done
    : setupPeeksLeft === 1
      ? TEXT.look.pickOne
      : TEXT.look.pickTwo

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-4 py-5">
      <GameHeader round={view.round} onOpenRules={() => setRulesOpen(true)} />

      {/* O placar lateral está aqui desde a olhada: numa partida nova, o
          leaderboard mostra os zeros e o limite. */}
      <ScoreboardDrawer />

      {/* O contexto da olhada é aviso flutuante; o relógio, que vale o tempo
          todo, fica fora dele e não some com o aviso. */}
      <FloatingNotice title={TEXT.look.title}>
        <p className="text-sm text-card-ink/70">{TEXT.look.intro}</p>
        <p className="mt-1 text-sm font-semibold">
          {TEXT.pass.lookProgress(
            table.players.length - table.look.pendingIds.length,
            table.players.length,
          )}
        </p>
      </FloatingNotice>

      {/* A carta virada no início é pública: pode pesar na escolha do que ver. */}
      {table.discardTop && (
        <section
          className="panel flex items-center justify-center gap-3"
          aria-label={TEXT.look.discardTitle}
        >
          <CardFace card={table.discardTop} className="w-24 shrink-0" />
          <p className="max-w-60 text-sm text-card-ink/70">
            {TEXT.look.discardStart(table.discardTop)}
          </p>
        </section>
      )}

      <section className="flex flex-col gap-3" aria-label={TEXT.table.yourHand}>
        <p className="text-center text-lg font-semibold" aria-live="polite">
          {prompt}
        </p>
        {/* A própria olhada também corre contra o relógio da sala: persistente,
            fora do aviso que sai sozinho. */}
        <Countdown deadline={turnDeadline ?? null} />
        <Hand
          hand={me.hand}
          mode={done ? 'none' : 'hidden'}
          onSelect={(slot) => send({ type: 'setup-peek', playerId: me.id, slot })}
        />
      </section>

      {canFinish && (
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => send({ type: 'setup-done', playerId: me.id })}
        >
          {TEXT.look.finish}
        </button>
      )}

      {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
    </div>
  )
}

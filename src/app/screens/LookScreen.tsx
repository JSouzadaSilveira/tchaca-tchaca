// Tela da olhada inicial. Não é um turno: ninguém joga aqui. No motor todos
// olham ao mesmo tempo; no mesmo aparelho isso vira fila: quem está com o
// aparelho vê 2 das próprias cartas, conclui e passa para o próximo. Quando o
// último conclui, a rodada começa com o jogador sorteado.
import { useState } from 'react'
import { TEXT } from '../../i18n/pt-BR'
import { CardFace } from '../components/Card'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { GameHeader } from '../components/GameHeader'
import { Hand } from '../components/Hand'
import { FloatingNotice } from '../components/FloatingNotice'
import { RulesModal } from '../components/RulesModal'
import { ScoreboardDrawer } from '../components/ScoreboardDrawer'
import { useGame } from '../game-context'

interface LookScreenProps {
  /** Presente só no modo local: encerrar a partida volta ao setup (confirmado). */
  onExitGame?: () => void
}

export function LookScreen({ onExitGame }: LookScreenProps) {
  const { view, table, send } = useGame()
  const [rulesOpen, setRulesOpen] = useState(false)
  const [exitOpen, setExitOpen] = useState(false)

  if (!view || !table.look) return null

  const { me } = view
  const setupPeeksLeft = me.setupPeeksLeft
  const done = setupPeeksLeft === 0
  const prompt = done
    ? TEXT.look.done
    : setupPeeksLeft === 1
      ? TEXT.look.pickOne
      : TEXT.look.pickTwo

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-4 py-5">
      <GameHeader
        round={view.round}
        onOpenRules={() => setRulesOpen(true)}
        onExitGame={onExitGame ? () => setExitOpen(true) : undefined}
      />

      {/* O placar lateral está aqui desde a olhada: numa partida nova, o
          leaderboard mostra os zeros e o limite. */}
      <ScoreboardDrawer />

      {/* O contexto da olhada é aviso flutuante: entra, fica um tempo e sai —
          o que persiste é a mão e o prompt. */}
      <FloatingNotice title={TEXT.look.title}>
        <p className="text-sm text-card-ink/70">{TEXT.look.intro}</p>
        <p className="mt-1 text-sm font-semibold">
          {TEXT.pass.lookProgress(
            table.players.length - table.look.pendingIds.length,
            table.players.length,
          )}
        </p>
      </FloatingNotice>

      {/* A carta virada no início é pública: aparece já na olhada, porque pode
          pesar na escolha de quais cartas cada um quer ver. */}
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
        <Hand
          hand={me.hand}
          mode={done ? 'none' : 'hidden'}
          onSelect={(slot) => send({ type: 'setup-peek', playerId: me.id, slot })}
        />
      </section>

      {done && (
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => send({ type: 'setup-done', playerId: me.id })}
        >
          {TEXT.look.finish}
        </button>
      )}

      {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
      {exitOpen && onExitGame && (
        <ConfirmDialog
          title={TEXT.confirm.endGameTitle}
          description={TEXT.confirm.endGameText}
          confirmLabel={TEXT.confirm.endGameConfirm}
          onConfirm={onExitGame}
          onCancel={() => setExitOpen(false)}
        />
      )}
    </div>
  )
}

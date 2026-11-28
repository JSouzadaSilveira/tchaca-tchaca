// Tela da olhada inicial. Não é um turno: ninguém joga aqui. Com o aparelho na
// mão, cada jogador vê 2 das próprias cartas e passa adiante. Quem começa a
// rodada olha por último e, ao ver a segunda carta, cai direto na própria vez,
// então nunca precisa "terminar" nem passar o aparelho.
import { useState } from 'react'
import { TEXT } from '../../i18n/pt-BR'
import { CardFace } from '../components/Card'
import { GameHeader } from '../components/GameHeader'
import { Hand } from '../components/Hand'
import { RulesModal } from '../components/RulesModal'
import { useGame } from '../game-context'
import { playerName } from '../players'

export function LookScreen() {
  const { view, table, send } = useGame()
  const [rulesOpen, setRulesOpen] = useState(false)

  if (!view || !table.look) return null

  const { me, setupPeeksLeft } = view
  const done = setupPeeksLeft === 0
  // O último da ordem é quem começa a rodada: depois dele não há a quem passar.
  const nextName = table.look.nextId ? playerName(table.players, table.look.nextId) : null
  const prompt = done
    ? TEXT.look.done
    : setupPeeksLeft === 1
      ? TEXT.look.pickOne
      : TEXT.look.pickTwo

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-4 px-4 py-5">
      <GameHeader round={view.round} onOpenRules={() => setRulesOpen(true)} />

      <section className="panel flex flex-col items-center gap-2 text-center">
        <h2 className="text-2xl font-extrabold">{TEXT.look.title}</h2>
        <p className="text-sm text-cream-muted">{TEXT.look.intro}</p>
        <p className="text-sm font-semibold">
          {TEXT.pass.lookProgress(table.look.lookedIds.length, table.players.length)}
        </p>
      </section>

      {/* A carta virada no início é pública: aparece já na olhada, porque pode
          pesar na escolha de quais cartas cada um quer ver. */}
      {table.discardTop && (
        <section
          className="panel flex items-center justify-center gap-3"
          aria-label={TEXT.look.discardTitle}
        >
          <CardFace card={table.discardTop} className="w-24 shrink-0" />
          <p className="max-w-60 text-sm text-cream-muted">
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
        {!nextName && (
          <p className="text-center text-sm text-cream-muted">{TEXT.look.lastOne}</p>
        )}
      </section>

      {done && nextName && (
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => send({ type: 'setup-done', playerId: me.id })}
        >
          {TEXT.look.passTo(nextName)}
        </button>
      )}

      {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
    </div>
  )
}

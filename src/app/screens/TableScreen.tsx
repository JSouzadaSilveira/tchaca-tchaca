// A mesa como a vê o jogador que está com o aparelho. Só existe em turno: a
// olhada inicial tem tela própria.
import { useState } from 'react'
import type { Action } from '../../engine'
import { TEXT } from '../../i18n/pt-BR'
import { ActionBar, type PendingChoice } from '../components/ActionBar'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { EventLog } from '../components/EventLog'
import { GameHeader } from '../components/GameHeader'
import { Hand, type SelectionMode } from '../components/Hand'
import { Opponents } from '../components/Opponents'
import { Piles } from '../components/Piles'
import { RulesModal } from '../components/RulesModal'
import { ScoreboardDrawer } from '../components/ScoreboardDrawer'
import { useGame } from '../game-context'

// Quem monta esta tela (HotSeatShell) usa a fase como chave, então o componente
// é remontado a cada mudança de fase e as escolhas abaixo começam do zero.
interface TableScreenProps {
  /** Presente só no modo local: encerrar a partida volta ao setup (confirmado). */
  onExitGame?: () => void
}

export function TableScreen({ onExitGame }: TableScreenProps) {
  const { view, table, send, busy, turnDeadline } = useGame()
  const [pending, setPending] = useState<PendingChoice>('none')
  const [confirmingCall, setConfirmingCall] = useState(false)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [exitOpen, setExitOpen] = useState(false)

  if (!view) return null

  const { me, phase } = view
  // A mão só responde se a jogada correspondente está na lista do legal:
  // online, quem espera vê a própria mão, mas tocá-la não manda jogada.
  const can = (type: Action['type']) => view.legal.some((action) => action.type === type)

  const handMode: SelectionMode =
    phase === 'decide' || (phase === 'turn' && pending === 'take')
      ? 'any'
      : phase === 'turn' && pending === 'peek'
        ? 'hidden'
        : 'none'

  const selectSlot = (slot: number) => {
    // Online a jogada anterior pode ainda estar a caminho: não acumula outra.
    if (busy) return
    if (phase === 'decide' && can('keep-flipped')) send({ type: 'keep-flipped', playerId: me.id, slot })
    else if (phase === 'turn' && pending === 'peek' && can('peek')) {
      send({ type: 'peek', playerId: me.id, slot })
    } else if (phase === 'turn' && pending === 'take' && can('take-discard')) {
      send({ type: 'take-discard', playerId: me.id, slot })
    }
  }

  return (
    <div className="mx-auto min-h-dvh w-full max-w-6xl px-3 py-3 sm:px-4 sm:py-4 xl:max-w-7xl">
      <GameHeader
        round={view.round}
        onOpenRules={() => setRulesOpen(true)}
        onExitGame={onExitGame ? () => setExitOpen(true) : undefined}
      />

      {/* O placar mora na lateral direita (aba + leaderboard) e não ocupa o topo. */}
      <ScoreboardDrawer />

      {/*
        Celular: uma coluna só, na ordem adversários, centro, ações, mão, histórico.
        Tela larga: duas colunas; as ações e a mão ficam à direita, sempre à vista.
      */}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:mt-4 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-start xl:grid-cols-[minmax(0,1fr)_460px] 2xl:grid-cols-[minmax(0,1fr)_520px]">
        <div className="contents lg:flex lg:flex-col lg:gap-4">
          <div className="order-1">
            <Opponents players={table.players} meId={me.id} />
          </div>

          <section className="panel order-2 flex flex-col items-center gap-3" aria-label={TEXT.table.center}>
            <Piles
              drawCount={table.drawCount}
              discardTop={table.discardTop}
              discardCount={table.discardCount}
              // A compra do monte é privada: a carta virada vem da visão do
              // jogador (o ator), nunca da mesa pública.
              flipped={view.flipped}
              flippedHidden={view.phase === 'decide' && !view.flipped}
            />
          </section>

          <div className="order-5">
            <EventLog />
          </div>
        </div>

        <div className="contents lg:flex lg:flex-col lg:gap-4">
          <div className="order-3">
            <ActionBar
              view={view}
              pending={pending}
              onPending={setPending}
              confirmingCall={confirmingCall}
              onConfirmingCall={setConfirmingCall}
              send={send}
              busy={busy}
              turnDeadline={turnDeadline}
            />
          </div>

          <section className="order-4 flex flex-col gap-2" aria-label={TEXT.table.yourHand}>
            <h2 className="text-sm font-semibold tracking-wide text-cream-muted uppercase">
              {TEXT.table.yourHand}
            </h2>
            <Hand hand={me.hand} mode={handMode} onSelect={selectSlot} />
          </section>
        </div>
      </div>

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

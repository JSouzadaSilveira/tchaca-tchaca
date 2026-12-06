// Painel de comando do jogador da vez: muda conforme a fase do turno.
import type { Action, PlayerView } from '../../engine'
import { TEXT } from '../../i18n/pt-BR'
import { playerName } from '../players'

/** Escolha em andamento no turno: espiar uma carta ou pegar do descarte. */
export type PendingChoice = 'none' | 'peek' | 'take'

interface ActionBarProps {
  view: PlayerView
  pending: PendingChoice
  onPending: (pending: PendingChoice) => void
  confirmingCall: boolean
  onConfirmingCall: (confirming: boolean) => void
  send: (action: Action) => void
  /** Online: jogada a caminho do servidor — nenhum botão de jogada responde. */
  busy?: boolean
}

export function ActionBar({ view, pending, onPending, confirmingCall, onConfirmingCall, send, busy }: ActionBarProps) {
  const { me, phase } = view
  const can = (type: Action['type']) => view.legal.some((action) => action.type === type)
  const callerName = view.tchaca ? playerName(view.players, view.tchaca.callerId) : null
  const choosing = pending !== 'none'
  const locked = busy === true

  return (
    <section className="panel flex flex-col gap-3" aria-label={TEXT.table.panel}>
      {callerName && (
        <p className="rounded-xl bg-danger/20 px-3 py-2 text-sm font-semibold">
          {TEXT.table.finalLap(callerName)}
        </p>
      )}

      {phase === 'turn' && !choosing && (
        <>
          <h2 className="text-lg font-bold">{TEXT.table.yourTurn}</h2>
          {/* Em tela larga as ações ficam numa coluna estreita, então vão empilhadas. */}
          <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
            <ChoiceButton
              title={TEXT.table.flip}
              hint={TEXT.table.flipHint}
              disabled={locked}
              onClick={() => send({ type: 'flip', playerId: me.id })}
            />
            <ChoiceButton
              title={TEXT.table.peek}
              hint={TEXT.table.peekHint}
              disabled={!can('peek') || locked}
              onClick={() => onPending('peek')}
            />
            <ChoiceButton
              title={TEXT.table.takeDiscard}
              hint={TEXT.table.takeDiscardHint}
              disabled={!can('take-discard') || locked}
              onClick={() => onPending('take')}
            />
          </div>
        </>
      )}

      {phase === 'turn' && choosing && (
        <>
          <h2 className="text-lg font-bold">
            {pending === 'peek' || !view.discardTop
              ? TEXT.table.pickPeek
              : TEXT.table.pickSwap(view.discardTop)}
          </h2>
          <p className="text-sm text-cream-muted">
            {pending === 'peek' ? TEXT.table.peekHint : TEXT.table.takeDiscardHint}
          </p>
          <button type="button" className="btn btn-quiet" onClick={() => onPending('none')}>
            {TEXT.table.cancel}
          </button>
        </>
      )}

      {phase === 'decide' && (
        <>
          <h2 className="text-lg font-bold">
            {view.flipped ? TEXT.table.decide(view.flipped) : TEXT.table.decideHint}
          </h2>
          <p className="text-sm text-cream-muted">{TEXT.table.decideHint}</p>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={locked}
            onClick={() => send({ type: 'discard-flipped', playerId: me.id })}
          >
            {TEXT.table.discard}
          </button>
        </>
      )}

      {phase === 'turn-end' && !confirmingCall && (
        <>
          <h2 className="text-lg font-bold">{TEXT.table.turnDone}</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              className="btn btn-primary"
              disabled={locked}
              onClick={() => send({ type: 'end-turn', playerId: me.id })}
            >
              {TEXT.table.pass}
            </button>
            {can('tchaca') && (
              <button
                type="button"
                className="btn btn-call"
                disabled={locked}
                onClick={() => onConfirmingCall(true)}
              >
                {TEXT.table.call}
              </button>
            )}
          </div>
        </>
      )}

      {phase === 'turn-end' && confirmingCall && (
        <>
          <h2 className="text-lg font-bold">{TEXT.table.callConfirm}</h2>
          <p className="text-sm text-cream-muted">{TEXT.table.callWarning}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              className="btn btn-call"
              disabled={locked}
              onClick={() => send({ type: 'tchaca', playerId: me.id })}
            >
              {TEXT.table.callYes}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => onConfirmingCall(false)}
            >
              {TEXT.table.callNo}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

function ChoiceButton({
  title,
  hint,
  disabled = false,
  onClick,
}: {
  title: string
  hint: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="btn btn-ghost flex-col gap-0.5 px-3 py-2 text-left lg:flex-row lg:items-center lg:gap-4"
      disabled={disabled}
      onClick={onClick}
    >
      <span className="text-base lg:w-36 lg:shrink-0">{title}</span>
      <span className="text-xs font-normal text-cream-muted">{hint}</span>
    </button>
  )
}

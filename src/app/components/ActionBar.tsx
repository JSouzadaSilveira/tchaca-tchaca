// Painel de comando do jogador da vez: muda conforme a fase do turno. Quem
// espera (só existe online, onde todos veem a mesa) vê de quem é a vez e o
// cronômetro, sem botão nenhum — no mesmo aparelho este painel nem chega a
// montar fora da vez, porque a visão é nula para quem não está com o aparelho.
import type { Action, PlayerView } from '../../engine'
import { TEXT } from '../../i18n/pt-BR'
import type { TurnDeadline } from '../../protocol/messages'
import { playerName } from '../players'
import { Countdown } from './Countdown'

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
  /** Prazo do turno, só online (ver GameApi). */
  turnDeadline?: TurnDeadline | null
}

export function ActionBar({
  view,
  pending,
  onPending,
  confirmingCall,
  onConfirmingCall,
  send,
  busy,
  turnDeadline,
}: ActionBarProps) {
  const { me, phase, actorId } = view
  const can = (type: Action['type']) => view.legal.some((action) => action.type === type)
  const callerName = view.tchaca ? playerName(view.players, view.tchaca.callerId) : null
  const choosing = pending !== 'none'
  const locked = busy === true
  // Fora da vez nem abre escolha: quem espera não aciona controle algum.
  const waiting = actorId !== null && actorId !== me.id

  return (
    <section className="panel flex flex-col gap-3" aria-label={TEXT.table.panel}>
      {callerName && (
        <p className="chip chip-danger w-full justify-center rounded-xl px-3 py-2 text-sm font-semibold">
          {TEXT.table.finalLap(callerName)}
        </p>
      )}

      {/* Online: a jogada saiu e o servidor ainda não respondeu. Dizer isso
          vale mais que botões mortos. */}
      {locked && (
        <p role="status" aria-live="polite" className="text-sm font-semibold text-gold-dark">
          {TEXT.table.sent}
        </p>
      )}

      {waiting ? (
        <>
          <h2 className="text-lg font-bold">
            {TEXT.pass.turnHint(playerName(view.players, actorId))}
          </h2>
          <Countdown deadline={turnDeadline ?? null} />
        </>
      ) : (
        <>
          {phase === 'turn' && !choosing && (
            <>
              <h2 className="text-lg font-bold">{TEXT.table.yourTurn}</h2>
              <Countdown deadline={turnDeadline ?? null} />
              {/* Em tela larga as ações ficam numa coluna estreita, então vão empilhadas. */}
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
                <ChoiceButton
                  title={TEXT.table.flip}
                  hint={TEXT.table.flipHint}
                  disabled={!can('flip') || locked}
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
              <p className="text-sm text-card-ink/70">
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
              <p className="text-sm text-card-ink/70">{TEXT.table.decideHint}</p>
              <Countdown deadline={turnDeadline ?? null} />
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!can('discard-flipped') || locked}
                onClick={() => send({ type: 'discard-flipped', playerId: me.id })}
              >
                {TEXT.table.discard}
              </button>
            </>
          )}

          {phase === 'turn-end' && !confirmingCall && (
            <>
              <h2 className="text-lg font-bold">{TEXT.table.turnDone}</h2>
              <Countdown deadline={turnDeadline ?? null} />
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!can('end-turn') || locked}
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
              <p className="text-sm text-card-ink/70">{TEXT.table.callWarning}</p>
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
      <span className="text-xs font-normal text-card-ink/70">{hint}</span>
    </button>
  )
}

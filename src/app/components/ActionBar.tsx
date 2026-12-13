// Painel de comando do jogador da vez: muda conforme a fase do turno. Quem
// espera vê de quem é a vez e o cronômetro, sem botão nenhum; na olhada
// inicial concluída, vê quem ainda está olhando.
import type { ReactNode } from 'react'
import type { Action, PlayerView } from '../../engine'
import { TEXT } from '../../i18n/pt-BR'
import type { TurnDeadline } from '../../protocol/messages'
import { playerName } from '../players'
import { Countdown } from './Countdown'
import { BellIcon, DeckIcon, DiscardIcon, PassIcon, PeekIcon, TakeIcon } from './cartoon'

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
          {/* Olhada inicial concluída: a rodada começa só quando o último
              terminar, e quem já acabou espera na própria mesa. */}
          {phase === 'setup' && (
            <>
              <h2 className="text-lg font-bold">{TEXT.look.waiting}</h2>
              {view.look && view.look.pendingIds.length > 0 && (
                <p className="text-sm text-card-ink/70">
                  {TEXT.online.status.looking(
                    view.look.pendingIds.length,
                    view.look.pendingIds.map((id) => playerName(view.players, id)).join(', '),
                  )}
                </p>
              )}
            </>
          )}

          {phase === 'turn' && !choosing && (
            <>
              <h2 className="text-lg font-bold">{TEXT.table.yourTurn}</h2>
              <Countdown deadline={turnDeadline ?? null} />
              {/* Só o que é legal entra na tela: botão desabilitado convida a
                  clicar e explica nada. Sem descarte não há "pegar", sem carta
                  virada para baixo não há "espiar" — a linha some e o grid
                  reparte o espaço entre os que restam. */}
              <div className="grid gap-2 sm:grid-flow-col sm:auto-cols-fr lg:grid-flow-row lg:auto-rows-auto">
                <ChoiceButton
                  title={TEXT.table.flip}
                  hint={TEXT.table.flipHint}
                  variant="btn-primary"
                  icon={<DeckIcon className="h-6 w-6 shrink-0" />}
                  disabled={locked}
                  onClick={() => send({ type: 'flip', playerId: me.id })}
                />
                {can('peek') && (
                  <ChoiceButton
                    title={TEXT.table.peek}
                    hint={TEXT.table.peekHint}
                    variant="btn-felt"
                    icon={<PeekIcon className="h-6 w-6 shrink-0" />}
                    disabled={locked}
                    onClick={() => onPending('peek')}
                  />
                )}
                {can('take-discard') && (
                  <ChoiceButton
                    title={TEXT.table.takeDiscard}
                    hint={TEXT.table.takeDiscardHint}
                    variant="btn-wine"
                    icon={<TakeIcon className="h-6 w-6 shrink-0" />}
                    disabled={locked}
                    onClick={() => onPending('take')}
                  />
                )}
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
                <DiscardIcon className="h-6 w-6 shrink-0" />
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
                  className="btn btn-ghost"
                  disabled={!can('end-turn') || locked}
                  onClick={() => send({ type: 'end-turn', playerId: me.id })}
                >
                  <PassIcon className="h-6 w-6 shrink-0" />
                  {TEXT.table.pass}
                </button>
                {can('tchaca') && (
                  <button
                    type="button"
                    className="btn btn-call"
                    disabled={locked}
                    onClick={() => onConfirmingCall(true)}
                  >
                    <BellIcon className="h-6 w-6 shrink-0" />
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
  icon,
  variant = 'btn-ghost',
  disabled = false,
  onClick,
}: {
  title: string
  hint: string
  /** Desenho da ação: o rótulo é lido, o ícone é reconhecido. */
  icon: ReactNode
  /** Classe de cor do .btn (btn-primary, btn-felt, btn-wine…). */
  variant?: string
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`btn ${variant} flex-col items-start gap-0.5 px-3 py-2 text-left lg:flex-row lg:items-center lg:gap-4`}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="flex items-center gap-2">
        {icon}
        <span className="text-base">{title}</span>
      </span>
      {/* Opacidade e não cor fixa: a dica herda a cor do texto do botão
          (ink no ouro, cream no feltro e no vinho). */}
      <span className="text-xs font-normal opacity-70 lg:w-44 lg:shrink-0">{hint}</span>
    </button>
  )
}

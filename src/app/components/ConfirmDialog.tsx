// Confirmação para ações que não têm volta. O botão destrutivo fica à
// esquerda, o cancelar fecha e devolve o foco — o Modal cuida disso.
import { TEXT } from '../../i18n/pt-BR'
import { Modal } from './RulesModal'

interface ConfirmDialogProps {
  title: string
  description: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal title={title} onClose={onCancel}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-cream-muted">{description}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" className="btn btn-call" onClick={onConfirm}>
            {confirmLabel}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            {TEXT.table.cancel}
          </button>
        </div>
      </div>
    </Modal>
  )
}

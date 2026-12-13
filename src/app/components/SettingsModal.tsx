// Botão flutuante no canto inferior direito e janela de preferências do jogador.
import { useState } from 'react'
import { TEXT } from '../../i18n/pt-BR'
import { inputClass } from './form'
import { useSettings } from '../settings/context'
import { Modal } from './RulesModal'
import { GearIcon } from './cartoon'

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings } = useSettings()

  return (
    <Modal title={TEXT.settings.title} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <div className="sticker flex flex-col gap-1 rounded-xl bg-white px-4 py-3 text-card-ink">
          <label className="flex flex-col gap-1">
            <span className="font-semibold">{TEXT.settings.playerName}</span>
            <input
              type="text"
              value={settings.name}
              maxLength={20}
              autoComplete="off"
              onChange={(event) => updateSettings({ name: event.target.value })}
              className={inputClass}
            />
          </label>
          <span className="text-sm text-card-ink/70">{TEXT.settings.playerNameHint}</span>
        </div>
        <div className="sticker flex items-center justify-between gap-4 rounded-xl bg-white px-4 py-3 text-card-ink">
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold">{TEXT.settings.turnSound}</span>
            <span className="text-sm text-card-ink/70">{TEXT.settings.turnSoundHint}</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.turnSound}
            aria-label={TEXT.settings.turnSound}
            onClick={() => updateSettings({ turnSound: !settings.turnSound })}
            className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border-2 border-card-ink transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-dark ${
              settings.turnSound ? 'bg-felt' : 'bg-card-ink/15'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full border-2 border-card-ink bg-white transition-transform duration-150 ${
                settings.turnSound ? 'translate-x-7' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
        <div className="sticker flex items-center justify-between gap-4 rounded-xl bg-white px-4 py-3 text-card-ink">
          <div className="flex flex-col gap-0.5">
            <span className="font-semibold">{TEXT.settings.blastAnimation}</span>
            <span className="text-sm text-card-ink/70">{TEXT.settings.blastAnimationHint}</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.blastAnimation}
            aria-label={TEXT.settings.blastAnimation}
            onClick={() => updateSettings({ blastAnimation: !settings.blastAnimation })}
            className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border-2 border-card-ink transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-dark ${
              settings.blastAnimation ? 'bg-felt' : 'bg-card-ink/15'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full border-2 border-card-ink bg-white transition-transform duration-150 ${
                settings.blastAnimation ? 'translate-x-7' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>
    </Modal>
  )
}

export function SettingsCorner() {
  const [open, setOpen] = useState(false)

  return (
    <>
      <button
        type="button"
        aria-label={TEXT.settings.open}
        title={TEXT.settings.title}
        onClick={() => setOpen(true)}
        className="btn btn-ghost btn-icon fixed right-3 bottom-3 z-30"
      >
        <GearIcon className="h-6 w-6" />
      </button>
      {open && <SettingsModal onClose={() => setOpen(false)} />}
    </>
  )
}

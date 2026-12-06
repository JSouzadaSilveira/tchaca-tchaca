// Tela inicial: quem vai jogar e a pontuação-limite.
import { useState } from 'react'
import { MAX_PLAYERS, MIN_PLAYERS, type GameConfig } from '../../engine'
import { GAME_NAME, TEXT } from '../../i18n/pt-BR'
import { Segmented, inputClass } from '../components/form'
import { RulesModal } from '../components/RulesModal'

const PLAYER_COUNTS = Array.from(
  { length: MAX_PLAYERS - MIN_PLAYERS + 1 },
  (_, index) => MIN_PLAYERS + index,
)
const LIMIT_OPTIONS = [25, 50, 100]

/** Nomes e limite usados na partida anterior, para já virem preenchidos. */
export interface SetupDefaults {
  names: string[]
  scoreLimit: number
}

interface SetupScreenProps {
  defaults: SetupDefaults
  onStart: (config: GameConfig) => void
  /** Volta ao menu principal. Presente quando a tela é aberta pelo menu. */
  onBack?: () => void
}

/** Completa a lista de nomes até o máximo de jogadores com nomes padrão. */
function padNames(names: string[]): string[] {
  return Array.from(
    { length: MAX_PLAYERS },
    (_, index) => names[index] ?? TEXT.setup.defaultName(index + 1),
  )
}

export function SetupScreen({ defaults, onStart, onBack }: SetupScreenProps) {
  const [count, setCount] = useState(
    Math.min(Math.max(defaults.names.length, MIN_PLAYERS), MAX_PLAYERS),
  )
  const [names, setNames] = useState<string[]>(() => padNames(defaults.names))
  const [limitChoice, setLimitChoice] = useState(defaults.scoreLimit)
  // O "outro valor" só vale enquanto o campo estiver preenchido.
  const [customLimit, setCustomLimit] = useState(
    LIMIT_OPTIONS.includes(defaults.scoreLimit) ? '' : String(defaults.scoreLimit),
  )
  const [rulesOpen, setRulesOpen] = useState(false)

  const visibleNames = names.slice(0, count)
  const trimmed = visibleNames.map((name) => name.trim())
  const nameBlank = trimmed.some((name) => name === '')
  const nameTaken = new Set(trimmed).size !== trimmed.length

  const usingCustomLimit = customLimit.trim() !== ''
  const limit = usingCustomLimit ? Number(customLimit) : limitChoice
  const limitInvalid = !Number.isInteger(limit) || limit < 1
  const formValid = !nameBlank && !nameTaken && !limitInvalid

  const start = () => {
    if (!formValid) return
    onStart({
      players: trimmed.map((name, index) => ({ id: `p${index + 1}`, name })),
      scoreLimit: limit,
    })
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-8">
      <header className="text-center">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">{GAME_NAME}</h1>
        <p className="mt-2 text-cream-muted">{TEXT.setup.intro}</p>
      </header>

      <section className="panel-cream flex flex-col gap-2">
        <h2 className="font-bold">{TEXT.setup.playerCount}</h2>
        <Segmented
          label={TEXT.setup.playerCount}
          value={count}
          options={PLAYER_COUNTS.map((option) => ({ value: option, label: String(option) }))}
          onChange={setCount}
        />
      </section>

      <section className="panel-cream flex flex-col gap-2">
        <h2 className="font-bold">{TEXT.setup.names}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {visibleNames.map((name, index) => (
            <label key={index} className="flex flex-col gap-1">
              <span className="text-sm text-card-ink/70">{TEXT.setup.player(index + 1)}</span>
              <input
                type="text"
                value={name}
                maxLength={20}
                autoComplete="off"
                onChange={(event) =>
                  setNames(names.map((current, position) => (position === index ? event.target.value : current)))
                }
                className={inputClass}
              />
            </label>
          ))}
        </div>
        {nameBlank && (
          <p role="alert" className="text-sm text-card-red">
            {TEXT.setup.nameBlank}
          </p>
        )}
        {nameTaken && (
          <p role="alert" className="text-sm text-card-red">
            {TEXT.setup.nameTaken}
          </p>
        )}
      </section>

      <section className="panel-cream flex flex-col gap-2">
        <h2 className="font-bold">{TEXT.setup.scoreLimit}</h2>
        {/* Enquanto o "outro valor" está preenchido, nenhum preset fica escolhido. */}
        <Segmented
          label={TEXT.setup.scoreLimit}
          value={usingCustomLimit ? null : limitChoice}
          options={LIMIT_OPTIONS.map((option) => ({ value: option, label: String(option) }))}
          onChange={(option) => {
            setLimitChoice(option)
            setCustomLimit('')
          }}
        />
        <label className="flex items-center gap-3 text-sm text-card-ink/70">
          <span>{TEXT.setup.customLimit}</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={customLimit}
            aria-label={TEXT.setup.customLimit}
            onChange={(event) => setCustomLimit(event.target.value)}
            className={`${inputClass} w-24`}
          />
        </label>
        <p className="text-xs text-card-ink/70">{TEXT.setup.scoreLimitHint}</p>
        {limitInvalid && (
          <p role="alert" className="text-sm text-card-red">
            {TEXT.setup.limitInvalid}
          </p>
        )}
      </section>

      <button type="button" className="btn btn-primary text-lg" disabled={!formValid} onClick={start}>
        {TEXT.setup.start}
      </button>
      <div className="flex justify-center gap-1">
        {onBack && (
          <button type="button" className="btn btn-ghost" onClick={onBack}>
            {TEXT.setup.back}
          </button>
        )}
        <button type="button" className="btn btn-ghost" onClick={() => setRulesOpen(true)}>
          {TEXT.setup.rules}
        </button>
      </div>

      {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
    </div>
  )
}

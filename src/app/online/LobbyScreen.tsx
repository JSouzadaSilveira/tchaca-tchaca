// Tela de entrada do jogo: o nome do jogador e os dois caminhos da mesa online.
// O nome mora nas preferências do aparelho — a próxima visita já o encontra
// preenchido, e ele também pode ser trocado nas configurações.
import { useState } from 'react'
import { GAME_NAME, TEXT } from '../../i18n/pt-BR'
import { Segmented, inputClass } from '../components/form'
import { useSettings } from '../settings/context'
import { useOnline } from './online-context'

/** Presets de tempo por turno, em segundos; 0 é a opção "sem limite". */
const TURN_OPTIONS = [15, 30, 60, 0]
const DEFAULT_TURN_SECONDS = 30

/** Presets de pontuação-limite. */
const LIMIT_OPTIONS = [25, 50, 100]
const DEFAULT_SCORE_LIMIT = 50

/** O que o usuário veio fazer: as configurações de sala só existem ao criar. */
type LobbyMode = 'create' | 'join'

export function LobbyScreen() {
  const { conn, send, dismissError } = useOnline()
  const { settings, updateSettings } = useSettings()
  const [mode, setMode] = useState<LobbyMode | null>(null)
  const [code, setCode] = useState('')
  const [turnChoice, setTurnChoice] = useState(DEFAULT_TURN_SECONDS)
  // O "outro valor" só vale enquanto o campo estiver preenchido.
  const [customTurn, setCustomTurn] = useState('')
  const [limitChoice, setLimitChoice] = useState(DEFAULT_SCORE_LIMIT)
  const [customLimit, setCustomLimit] = useState('')

  const name = settings.name
  const nameBlank = name.trim() === ''
  const codeBlank = code.trim() === ''
  // Sem conexão nada chega ao servidor: os botões ficam de fora enquanto isso.
  const offline = conn !== 'online'

  const usingCustomTurn = customTurn.trim() !== ''
  const turnSeconds = usingCustomTurn ? Number(customTurn) : turnChoice
  const turnInvalid = !Number.isInteger(turnSeconds) || turnSeconds < 0

  const usingCustomLimit = customLimit.trim() !== ''
  const scoreLimit = usingCustomLimit ? Number(customLimit) : limitChoice
  const limitInvalid = !Number.isInteger(scoreLimit) || scoreLimit < 1

  const create = () => {
    if (nameBlank || turnInvalid || limitInvalid || offline) return
    // Uma tentativa nova não deve mostrar a recusa da anterior.
    dismissError()
    send({ type: 'create', name: name.trim(), scoreLimit, turnSeconds })
  }

  const join = () => {
    if (nameBlank || codeBlank || offline) return
    dismissError()
    // O código da sala é sempre em maiúsculas; digitar em minúsculas não deve
    // custar uma recusa do servidor.
    send({ type: 'join', code: code.trim().toUpperCase(), name: name.trim() })
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-5 px-4 py-8">
      <header className="text-center">
        <h1 className="font-display text-4xl font-extrabold tracking-tight">{GAME_NAME}</h1>
        <p className="mt-2 text-cream-muted">{TEXT.online.lobby.tagline}</p>
      </header>

      <section className="panel-cream flex flex-col gap-3">
        {/* Identidade primeiro: vale para criar e para entrar, e já fica salva. */}
        <label className="flex flex-col gap-1">
          <span className="text-sm text-card-ink/70">{TEXT.online.lobby.name}</span>
          <input
            type="text"
            value={name}
            maxLength={20}
            autoComplete="off"
            onChange={(event) => updateSettings({ name: event.target.value })}
            className={inputClass}
          />
        </label>
        {nameBlank && (
          <p role="alert" className="text-sm text-card-red">
            {TEXT.online.lobby.nameRequired}
          </p>
        )}

        {/* O caminho escolhe o que a tela mostra: quem cria vê a regra da casa;
            quem entra só precisa do código. Sem escolha, só os dois botões. */}
        {mode === null ? (
          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
            <button
              type="button"
              className="btn btn-wine text-lg"
              disabled={nameBlank || offline}
              onClick={() => setMode('create')}
            >
              {TEXT.online.lobby.create}
            </button>
            <button
              type="button"
              className="btn btn-primary text-lg"
              disabled={nameBlank || offline}
              onClick={() => setMode('join')}
            >
              {TEXT.online.lobby.join}
            </button>
          </div>
        ) : mode === 'create' ? (
          <>
            <h2 className="font-bold">{TEXT.online.lobby.turnTime}</h2>
            <Segmented
              label={TEXT.online.lobby.turnTime}
              value={usingCustomTurn ? null : turnChoice}
              columns={4}
              options={TURN_OPTIONS.map((option) => ({
                value: option,
                label: option === 0 ? TEXT.online.lobby.turnUnlimited : String(option),
              }))}
              onChange={(option) => {
                setTurnChoice(option)
                setCustomTurn('')
              }}
            />
            <label className="flex items-center gap-3 text-sm text-card-ink/70">
              <span>{TEXT.online.lobby.customTurnTime}</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                value={customTurn}
                aria-label={TEXT.online.lobby.customTurnTime}
                onChange={(event) => setCustomTurn(event.target.value)}
                className={`${inputClass} w-24`}
              />
              <span className="text-xs">{TEXT.online.room.turnTime(turnSeconds)}</span>
            </label>
            <p className="text-xs text-card-ink/70">{TEXT.online.lobby.turnTimeHint}</p>
            {turnInvalid && (
              <p role="alert" className="text-sm text-card-red">
                {TEXT.setup.limitInvalid}
              </p>
            )}

            <h2 className="font-bold">{TEXT.setup.scoreLimit}</h2>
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

            <button
              type="button"
              className="btn btn-primary text-lg"
              disabled={nameBlank || turnInvalid || limitInvalid || offline}
              onClick={create}
            >
              {TEXT.online.lobby.create}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setMode(null)}
            >
              {TEXT.online.lobby.back}
            </button>
          </>
        ) : (
          <>
            <h2 className="font-bold">{TEXT.online.lobby.hasCode}</h2>
            <label className="flex flex-col gap-1">
              <span className="text-sm text-card-ink/70">{TEXT.online.lobby.code}</span>
              <input
                type="text"
                value={code}
                maxLength={8}
                autoComplete="off"
                aria-label={TEXT.online.lobby.code}
                // Quem escolheu "Entrar em sala" veio digitar o código: o campo
                // nasce com o foco.
                autoFocus
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                className={`${inputClass} tracking-widest uppercase`}
              />
            </label>
            {codeBlank && (
              <p role="alert" className="text-sm text-card-red">
                {TEXT.online.lobby.codeRequired}
              </p>
            )}
            <button
              type="button"
              className="btn btn-primary text-lg"
              disabled={nameBlank || codeBlank || offline}
              onClick={join}
            >
              {TEXT.online.lobby.joinConfirm}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setMode(null)}
            >
              {TEXT.online.lobby.back}
            </button>
          </>
        )}
      </section>

      {offline && (
        <p role="status" className="text-center text-sm font-semibold text-gold-dark" aria-live="polite">
          {conn === 'offline' ? TEXT.online.status.reconnecting : TEXT.online.status.connecting}
        </p>
      )}
    </div>
  )
}

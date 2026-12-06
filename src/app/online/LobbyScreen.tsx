// Lobby do modo online: criar sala ou entrar num código, cada um no aparelho.
// O nome sugerido vem da sessão anterior, guardada no aparelho.
import { useState } from 'react'
import { GAME_NAME, TEXT } from '../../i18n/pt-BR'
import { useOnline } from './online-context'
import { loadSession } from './session'

const inputClass =
  'rounded-lg bg-white/10 px-3 py-2 text-base text-cream ring ring-white/15 focus:ring-2 focus:ring-gold focus:outline-none'

interface LobbyScreenProps {
  /** Volta ao modo local. */
  onExit: () => void
}

export function LobbyScreen({ onExit }: LobbyScreenProps) {
  const { conn, send, dismissError } = useOnline()
  const [name, setName] = useState(() => loadSession()?.name ?? '')
  const [code, setCode] = useState('')

  const nameBlank = name.trim() === ''
  const codeBlank = code.trim() === ''
  // Sem conexão nada chega ao servidor: os botões ficam de fora enquanto isso.
  const offline = conn !== 'online'

  const create = () => {
    if (nameBlank || offline) return
    // Uma tentativa nova não deve mostrar a recusa da anterior.
    dismissError()
    send({ type: 'create', name: name.trim() })
  }

  const join = () => {
    if (nameBlank || codeBlank || offline) return
    dismissError()
    // O código da sala é sempre em maiúsculas; digitar em minúsculas não deve
    // custar uma recusa do servidor.
    send({ type: 'join', code: code.trim().toUpperCase(), name: name.trim() })
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-xl flex-col gap-5 px-4 py-8">
      <header className="text-center">
        <h1 className="text-4xl font-extrabold tracking-tight">{GAME_NAME}</h1>
        <p className="mt-2 text-cream-muted">{TEXT.online.lobby.intro}</p>
      </header>

      <section className="panel flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-sm text-cream-muted">{TEXT.online.lobby.name}</span>
          <input
            type="text"
            value={name}
            maxLength={20}
            autoComplete="off"
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </label>
        {nameBlank && (
          <p role="alert" className="text-sm text-danger">
            {TEXT.online.lobby.nameRequired}
          </p>
        )}
        <button type="button" className="btn btn-primary text-lg" disabled={nameBlank || offline} onClick={create}>
          {TEXT.online.lobby.create}
        </button>
      </section>

      <section className="panel flex flex-col gap-3">
        <h2 className="font-bold">{TEXT.online.lobby.hasCode}</h2>
        <label className="flex flex-col gap-1">
          <span className="text-sm text-cream-muted">{TEXT.online.lobby.code}</span>
          <input
            type="text"
            value={code}
            maxLength={8}
            autoComplete="off"
            aria-label={TEXT.online.lobby.code}
            onChange={(event) => setCode(event.target.value.toUpperCase())}
            className={`${inputClass} tracking-widest uppercase`}
          />
        </label>
        {codeBlank && (
          <p role="alert" className="text-sm text-danger">
            {TEXT.online.lobby.codeRequired}
          </p>
        )}
        <button
          type="button"
          className="btn btn-ghost text-lg"
          disabled={nameBlank || codeBlank || offline}
          onClick={join}
        >
          {TEXT.online.lobby.join}
        </button>
      </section>

      {offline && (
        <p role="status" className="text-center text-sm font-semibold text-gold" aria-live="polite">
          {conn === 'offline' ? TEXT.online.status.reconnecting : TEXT.online.status.connecting}
        </p>
      )}

      <button type="button" className="btn btn-quiet" onClick={onExit}>
        {TEXT.online.lobby.back}
      </button>
    </div>
  )
}

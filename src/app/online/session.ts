// Sessão online guardada no aparelho: as credenciais do lugar na sala.
//
// Serve para a reconexão reentrar sozinha (rejoin) e para os formulários já
// virem com o nome de antes. A chave é versionada: se o formato mudar, o que
// estiver salvo na chave antiga é simplesmente ignorado, nunca quebra a página.

export interface OnlineSession {
  code: string
  playerId: string
  /** Só trafega na mensagem `joined` e mora aqui; prova quem é o lugar na sala. */
  token: string
  name: string
}

const KEY = 'tchaca-online:v1'

function isSession(value: unknown): value is OnlineSession {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.code === 'string' &&
    record.code !== '' &&
    typeof record.playerId === 'string' &&
    record.playerId !== '' &&
    typeof record.token === 'string' &&
    record.token !== '' &&
    typeof record.name === 'string'
  )
}

export function loadSession(): OnlineSession | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const data: unknown = JSON.parse(raw)
    return isSession(data) ? data : null
  } catch {
    // JSON quebrado ou storage indisponível: sem sessão é um estado válido.
    return null
  }
}

export function saveSession(session: OnlineSession): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(session))
  } catch {
    // Navegação privada e cota cheia lançam: o jogo segue, só sem reconexão.
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // idem
  }
}

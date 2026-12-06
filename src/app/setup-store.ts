// Defaults da partida local guardados no aparelho: os nomes e o limite da
// última partida, para o setup já vir preenchido. Espelha o padrão de
// online/session.ts: chave versionada (o formato antigo é ignorado, nunca
// quebra a página), validação de forma e silêncio se o storage falhar.
//
// A partida em andamento não é persistida de propósito: recarregar recomeça,
// e a saída no meio do jogo avisa disso. A contagem de jogadores não entra
// porque já está nos nomes (o setup mostra exatamente `names.length` campos).
import { MAX_PLAYERS, MIN_PLAYERS } from '../engine'

export interface SetupStore {
  names: string[]
  scoreLimit: number
}

const KEY = 'tchaca-hotseat:v1'

function isSetup(value: unknown): value is SetupStore {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    Array.isArray(record.names) &&
    record.names.length >= MIN_PLAYERS &&
    record.names.length <= MAX_PLAYERS &&
    record.names.every((name) => typeof name === 'string') &&
    typeof record.scoreLimit === 'number' &&
    Number.isInteger(record.scoreLimit) &&
    record.scoreLimit >= 1
  )
}

export function loadSetup(): SetupStore | null {
  try {
    const raw = globalThis.localStorage.getItem(KEY)
    if (!raw) return null
    const data: unknown = JSON.parse(raw)
    return isSetup(data) ? data : null
  } catch {
    // JSON quebrado ou storage indisponível: sem defaults é um estado válido.
    return null
  }
}

export function saveSetup(setup: SetupStore): void {
  try {
    globalThis.localStorage.setItem(KEY, JSON.stringify(setup))
  } catch {
    // Navegação privada e cota cheia lançam: o jogo segue, só sem lembrança.
  }
}

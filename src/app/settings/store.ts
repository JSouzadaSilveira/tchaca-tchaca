// Preferências do jogador guardadas no aparelho: chave versionada, validação
// de forma e silêncio se o storage falhar.
export interface UserSettings {
  /** Nome do jogador no online; também mora na sessão da sala, mas nasce aqui. */
  name: string
  turnSound: boolean
  /** Explosão do tchaca-tchaca na tela quando outro jogador pede. */
  blastAnimation: boolean
}

export const DEFAULT_SETTINGS: UserSettings = {
  name: '',
  turnSound: true,
  blastAnimation: true,
}

const KEY = 'tchaca-settings:v1'

export function loadSettings(): UserSettings {
  try {
    const raw = globalThis.localStorage.getItem(KEY)
    if (!raw) return { ...DEFAULT_SETTINGS }
    const data: unknown = JSON.parse(raw)
    if (typeof data !== 'object' || data === null) return { ...DEFAULT_SETTINGS }
    const record = data as Record<string, unknown>
    return {
      name: typeof record.name === 'string' ? record.name : DEFAULT_SETTINGS.name,
      turnSound:
        typeof record.turnSound === 'boolean' ? record.turnSound : DEFAULT_SETTINGS.turnSound,
      blastAnimation:
        typeof record.blastAnimation === 'boolean'
          ? record.blastAnimation
          : DEFAULT_SETTINGS.blastAnimation,
    }
  } catch {
    return { ...DEFAULT_SETTINGS }
  }
}

export function saveSettings(settings: UserSettings): void {
  try {
    globalThis.localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    // Navegação privada e cota cheia lançam: o jogo segue sem persistir.
  }
}

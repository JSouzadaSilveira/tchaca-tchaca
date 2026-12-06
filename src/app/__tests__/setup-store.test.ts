// Defaults do hot-seat no aparelho: roundtrip, forma inválida e storage falhando.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadSetup, saveSetup } from '../setup-store'

/** Um localStorage mínimo, para os testes rodarem em Node puro. */
function stubStorage(impl: {
  getItem?: (key: string) => string | null
  setItem?: (key: string, value: string) => void
  removeItem?: (key: string) => void
} = {}): void {
  vi.stubGlobal('localStorage', {
    getItem: impl.getItem ?? (() => null),
    setItem: impl.setItem ?? (() => {}),
    removeItem: impl.removeItem ?? (() => {}),
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('setup-store', () => {
  it('salva e recarrega os defaults', () => {
    const store = new Map<string, string>()
    stubStorage({
      getItem: (key) => store.get(key) ?? null,
      setItem: (key, value) => store.set(key, value),
    })

    saveSetup({ names: ['Ana', 'Bia', 'Cida'], scoreLimit: 25 })
    expect(loadSetup()).toEqual({ names: ['Ana', 'Bia', 'Cida'], scoreLimit: 25 })
  })

  it('sem nada salvo devolve null', () => {
    stubStorage()
    expect(loadSetup()).toBeNull()
  })

  it('conteúdo de forma inválida é ignorado, nunca quebra a página', () => {
    stubStorage({ getItem: () => JSON.stringify({ names: 'Ana', scoreLimit: 50 }) })
    expect(loadSetup()).toBeNull()

    stubStorage({ getItem: () => JSON.stringify({ names: ['Ana', 'Bia'], scoreLimit: 0 }) })
    expect(loadSetup()).toBeNull()

    stubStorage({ getItem: () => 'não é json' })
    expect(loadSetup()).toBeNull()
  })

  it('storage lançando fica em silêncio: salvar e carregar nunca derrubam o jogo', () => {
    stubStorage({
      getItem: () => {
        throw new Error('storage indisponível')
      },
      setItem: () => {
        throw new Error('cota cheia')
      },
    })

    expect(loadSetup()).toBeNull()
    expect(() => saveSetup({ names: ['Ana', 'Bia'], scoreLimit: 50 })).not.toThrow()
  })
})

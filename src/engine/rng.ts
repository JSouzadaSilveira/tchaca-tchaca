// Números aleatórios. O motor recebe a fonte por parâmetro para os testes serem reproduzíveis.

/** Fonte de números aleatórios: devolve um valor de 0 (inclusivo) a 1 (exclusivo). */
export type Rng = () => number

/** Gerador pequeno e determinístico (mulberry32), para testes reproduzíveis. */
export function createSeededRng(seed: number): Rng {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Fisher–Yates. Devolve uma cópia embaralhada, sem modificar o original. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const swapped = result[i]
    result[i] = result[j]
    result[j] = swapped
  }
  return result
}

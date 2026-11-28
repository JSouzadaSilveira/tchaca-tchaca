import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const engineDir = fileURLToPath(new URL('..', import.meta.url))

function engineSources() {
  return readdirSync(engineDir)
    .filter((name) => name.endsWith('.ts'))
    .map((file) => ({ file, code: readFileSync(`${engineDir}/${file}`, 'utf8') }))
}

// O motor também vai rodar no servidor (Fase 4), então ele não pode depender
// de React, da interface nem de recursos do navegador. O tsconfig.engine.json
// já compila o motor sem os tipos de DOM; estes testes guardam o resto.
describe('limite do motor', () => {
  it('o motor não importa React, a interface nem os textos', () => {
    const sources = engineSources()
    expect(sources.length).toBeGreaterThan(5)

    for (const { file, code } of sources) {
      expect(code, file).not.toMatch(/from\s+['"](react|react-dom)/)
      expect(code, file).not.toMatch(/from\s+['"]\.\.\/(app|i18n)\//)
    }
  })

  it('o motor não usa recursos do navegador', () => {
    for (const { file, code } of engineSources()) {
      expect(code, file).not.toMatch(/\b(document|window|localStorage|navigator)\b/)
    }
  })
})

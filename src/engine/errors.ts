// Erros das regras. Jogada que as regras não permitem lança um RuleError com um
// código tipado, e o estado recebido fica intacto.
export type RuleErrorCode =
  | 'invalid-config'
  | 'unknown-player'
  | 'not-your-turn'
  | 'wrong-phase'
  | 'invalid-slot'
  | 'card-already-known'
  | 'no-peeks-left'
  | 'setup-already-done'
  | 'empty-discard'
  | 'tchaca-already-called'
  | 'deck-exhausted'

/** Jogada que as regras não permitem. O código diz qual regra foi quebrada. */
export class RuleError extends Error {
  readonly code: RuleErrorCode

  constructor(code: RuleErrorCode, message: string) {
    super(message)
    this.name = 'RuleError'
    this.code = code
  }
}

// Ponto único de entrada do motor.
export {
  RANKS,
  RANK_POINTS,
  SUITS,
  cardPoints,
  handPoints,
} from './cards'
export { DECKS, DECK_SIZE, TOTAL_CARDS, buildDeck } from './deck'
export {
  RuleError,
  applyAction,
  createGame,
  forfeitTurn,
  isPublicPhase,
  legalActions,
  type RuleErrorCode,
} from './game'
export { createSeededRng, shuffle, type Rng } from './rng'
export {
  HAND_SIZE,
  MAX_PLAYERS,
  MIN_PLAYERS,
  START_PEEKS,
  type Action,
  type Card,
  type GameConfig,
  type GameState,
  type HandSlot,
  type Phase,
  type PlayerState,
  type PublicEvent,
  type Rank,
  type RoundOutcome,
  type RoundResult,
  type RoundRow,
  type Suit,
  type TchacaState,
} from './types'
export {
  publicView,
  viewFor,
  type LookInfo,
  type PlayerView,
  type PublicView,
  type ViewPlayer,
  type ViewSlot,
} from './view'

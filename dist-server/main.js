// src/server/main.ts
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import sirv from "sirv";
import { WebSocketServer } from "ws";

// src/server/rooms.ts
import { randomBytes } from "node:crypto";

// src/engine/cards.ts
var SUITS = ["hearts", "diamonds", "spades", "clubs"];
var RANKS = [
  "A",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K"
];
var RANK_POINTS = {
  A: 1,
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  "10": 10,
  J: 10,
  Q: 10,
  K: 0
};
function cardPoints(card) {
  return RANK_POINTS[card.rank];
}
function handPoints(cards) {
  return cards.reduce((sum, card) => sum + cardPoints(card), 0);
}

// src/engine/deck.ts
var DECKS = 2;
var DECK_SIZE = 52;
var TOTAL_CARDS = DECKS * DECK_SIZE;
function buildDeck() {
  const cards = [];
  for (let deck = 0; deck < DECKS; deck++) {
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        cards.push({ id: `${deck}-${suit}-${rank}`, suit, rank });
      }
    }
  }
  return cards;
}

// src/engine/errors.ts
var RuleError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "RuleError";
    this.code = code;
  }
};

// src/engine/rng.ts
function shuffle(items, rng) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const swapped = result[i];
    result[i] = result[j];
    result[j] = swapped;
  }
  return result;
}

// src/engine/types.ts
var HAND_SIZE = 4;
var MIN_PLAYERS = 2;
var MAX_PLAYERS = 6;
var START_PEEKS = 2;

// src/engine/setup.ts
function validateConfig(config) {
  const count = config.players.length;
  if (!Number.isInteger(count) || count < MIN_PLAYERS || count > MAX_PLAYERS) {
    throw new RuleError(
      "invalid-config",
      `S\xE3o necess\xE1rios entre ${MIN_PLAYERS} e ${MAX_PLAYERS} jogadores; vieram ${count}.`
    );
  }
  const ids = /* @__PURE__ */ new Set();
  for (const player of config.players) {
    if (!player.id) {
      throw new RuleError("invalid-config", "Todo jogador precisa de um id.");
    }
    if (ids.has(player.id)) {
      throw new RuleError("invalid-config", `Id de jogador repetido: "${player.id}".`);
    }
    ids.add(player.id);
    if (!player.name.trim()) {
      throw new RuleError("invalid-config", "Todo jogador precisa de um nome.");
    }
  }
  if (!Number.isInteger(config.scoreLimit) || config.scoreLimit < 1) {
    throw new RuleError("invalid-config", "A pontua\xE7\xE3o-limite precisa ser um n\xFAmero inteiro positivo.");
  }
}
function deal(players, rng) {
  const deck = shuffle(buildDeck(), rng);
  for (const player of players) {
    player.hand = [];
  }
  for (let round = 0; round < HAND_SIZE; round++) {
    for (const player of players) {
      const card = deck.pop();
      if (!card) {
        throw new RuleError("deck-exhausted", "Faltaram cartas para distribuir.");
      }
      player.hand.push({ card, knownByOwner: false });
    }
  }
  return deck;
}
function startRound(state, firstPlayerIndex) {
  state.phase = "setup";
  state.firstPlayerIndex = firstPlayerIndex;
  state.actorIndex = firstPlayerIndex;
  state.setupPeeksLeft = state.players.map(() => START_PEEKS);
  state.setupDone = state.players.map(() => false);
  const starter = state.drawPile.pop();
  if (!starter) {
    throw new RuleError("deck-exhausted", "Faltou carta para come\xE7ar o descarte.");
  }
  state.discardPile = [starter];
  state.log.push({ type: "discard-start", card: starter });
}
function beginTurns(state) {
  state.phase = "turn";
  state.actorIndex = state.firstPlayerIndex;
}
function createGame(config, rng = Math.random) {
  validateConfig(config);
  const players = config.players.map((player) => ({
    id: player.id,
    name: player.name,
    hand: [],
    score: 0
  }));
  const drawPile = deal(players, rng);
  const firstPlayerIndex = Math.floor(rng() * players.length) % players.length;
  const state = {
    players,
    scoreLimit: config.scoreLimit,
    round: 1,
    phase: "setup",
    actorIndex: firstPlayerIndex,
    firstPlayerIndex,
    drawPile,
    discardPile: [],
    flipped: null,
    tchaca: null,
    setupPeeksLeft: [],
    setupDone: [],
    log: [],
    roundResult: null,
    history: [],
    winnerIds: []
  };
  startRound(state, firstPlayerIndex);
  return state;
}
function hiddenSlots(player) {
  const slots = [];
  player.hand.forEach((slot, index) => {
    if (!slot.knownByOwner) slots.push(index);
  });
  return slots;
}
function setupActions(state, index) {
  const who = state.players[index].id;
  if (state.setupDone[index]) return [];
  return hiddenSlots(state.players[index]).map((slot) => ({
    type: "setup-peek",
    playerId: who,
    slot
  }));
}
function setupIndexOf(state, playerId) {
  const index = state.players.findIndex((player) => player.id === playerId);
  if (index === -1) {
    throw new RuleError("unknown-player", `Jogador desconhecido: "${playerId}".`);
  }
  return index;
}

// src/engine/game.ts
var LOG_LIMIT = 60;
function isPublicPhase(phase) {
  return phase === "round-over" || phase === "game-over";
}
function legalActions(state, playerId) {
  if (state.phase === "game-over") return [];
  if (state.phase === "round-over") {
    const known = playerId === void 0 || state.players.some((player) => player.id === playerId);
    return known ? [{ type: "next-round" }] : [];
  }
  if (state.phase === "setup") {
    const indexes = playerId === void 0 ? state.players.map((_, index) => index) : [state.players.findIndex((player) => player.id === playerId)].filter(
      (index) => index !== -1
    );
    return indexes.flatMap((index) => setupActions(state, index));
  }
  const actor = state.players[state.actorIndex];
  if (!actor || playerId !== void 0 && playerId !== actor.id) return [];
  const who = actor.id;
  switch (state.phase) {
    case "turn": {
      const actions = [{ type: "flip", playerId: who }];
      for (const slot of hiddenSlots(actor)) {
        actions.push({ type: "peek", playerId: who, slot });
      }
      if (state.discardPile.length > 0) {
        for (let slot = 0; slot < HAND_SIZE; slot++) {
          actions.push({ type: "take-discard", playerId: who, slot });
        }
      }
      return actions;
    }
    case "decide": {
      const actions = [{ type: "discard-flipped", playerId: who }];
      for (let slot = 0; slot < HAND_SIZE; slot++) {
        actions.push({ type: "keep-flipped", playerId: who, slot });
      }
      return actions;
    }
    case "turn-end": {
      const actions = [{ type: "end-turn", playerId: who }];
      if (!state.tchaca) actions.push({ type: "tchaca", playerId: who });
      return actions;
    }
  }
}
function draft(state) {
  return {
    ...state,
    players: state.players.map((player) => ({
      ...player,
      hand: player.hand.map((slot) => ({ ...slot }))
    })),
    drawPile: [...state.drawPile],
    discardPile: [...state.discardPile],
    setupPeeksLeft: [...state.setupPeeksLeft],
    setupDone: [...state.setupDone],
    log: [...state.log],
    // O array precisa ser próprio: o `endRound` não pode mexer no histórico
    // que o estado anterior ainda referencia. As linhas de dentro nunca
    // mudam depois de criadas, então a cópia rasa do array basta.
    history: [...state.history]
  };
}
function trimLog(state) {
  if (state.log.length > LOG_LIMIT) {
    state.log.splice(0, state.log.length - LOG_LIMIT);
  }
}
function requireActor(state, action) {
  const index = state.players.findIndex((player) => player.id === action.playerId);
  if (index === -1) {
    throw new RuleError("unknown-player", `Jogador desconhecido: "${action.playerId}".`);
  }
  if (index !== state.actorIndex) {
    throw new RuleError("not-your-turn", `N\xE3o \xE9 a vez de "${action.playerId}".`);
  }
  return index;
}
function requirePhase(state, ...phases) {
  if (!phases.includes(state.phase)) {
    throw new RuleError(
      "wrong-phase",
      `Esta jogada n\xE3o vale na fase "${state.phase}".`
    );
  }
}
function requireSlot(player, slot) {
  const handSlot = Number.isInteger(slot) ? player.hand[slot] : void 0;
  if (!handSlot) {
    throw new RuleError("invalid-slot", `Posi\xE7\xE3o de m\xE3o inv\xE1lida: ${slot}.`);
  }
  return handSlot;
}
function requireHiddenSlot(player, slot) {
  const handSlot = requireSlot(player, slot);
  if (handSlot.knownByOwner) {
    throw new RuleError("card-already-known", "Esta carta j\xE1 est\xE1 vis\xEDvel para o dono.");
  }
}
function requireFlipped(state) {
  if (!state.flipped) {
    throw new RuleError("wrong-phase", "N\xE3o h\xE1 carta virada na mesa.");
  }
  return state.flipped;
}
function drawCard(state, rng) {
  if (state.drawPile.length === 0) {
    if (state.discardPile.length <= 1) {
      throw new RuleError("deck-exhausted", "N\xE3o h\xE1 cartas para recompor o monte.");
    }
    const discardTop = state.discardPile[state.discardPile.length - 1];
    state.drawPile = shuffle(state.discardPile.slice(0, -1), rng);
    state.discardPile = [discardTop];
    state.log.push({ type: "reshuffle", drawCount: state.drawPile.length });
  }
  const card = state.drawPile.pop();
  if (!card) {
    throw new RuleError("deck-exhausted", "O monte estava vazio.");
  }
  return card;
}
function passTurn(state) {
  state.actorIndex = (state.actorIndex + 1) % state.players.length;
  const nextActor = state.players[state.actorIndex];
  if (state.tchaca && nextActor.id === state.tchaca.callerId) {
    endRound(state);
  } else {
    state.phase = "turn";
  }
}
function endRound(state) {
  const callerIndex = state.players.findIndex((player) => player.id === state.tchaca?.callerId);
  if (callerIndex === -1 || !state.tchaca) {
    throw new RuleError("wrong-phase", "A rodada s\xF3 acaba depois de um tchaca-tchaca.");
  }
  const callerId = state.tchaca.callerId;
  const points = state.players.map(
    (player) => handPoints(player.hand.map((slot) => slot.card))
  );
  const lowest = Math.min(...points);
  const callerIsLowest = points[callerIndex] === lowest;
  const rows = state.players.map((player, index) => {
    const isCaller = index === callerIndex;
    const outcome = isCaller ? callerIsLowest ? "zero" : "double" : "normal";
    const scored = outcome === "zero" ? 0 : outcome === "double" ? points[index] * 2 : points[index];
    return {
      playerId: player.id,
      name: player.name,
      hand: player.hand.map((slot) => slot.card),
      points: points[index],
      scored,
      total: player.score + scored,
      outcome,
      isCaller
    };
  });
  state.players.forEach((player, index) => {
    player.score = rows[index].total;
  });
  const totals = rows.map((row) => row.total);
  const lowestTotal = Math.min(...totals);
  const leaders = state.players.filter((_, index) => totals[index] === lowestTotal).map((p) => p.id);
  const limitReached = totals.some((total) => total >= state.scoreLimit);
  const roundResult = {
    round: state.round,
    callerId,
    rows,
    tiebreak: limitReached && leaders.length > 1
  };
  state.roundResult = roundResult;
  const record = {
    round: state.round,
    callerId,
    rows: rows.map(
      ({ hand: _hand, ...scoreRow }) => scoreRow
    ),
    tiebreak: roundResult.tiebreak
  };
  state.history = [...state.history, record];
  state.tchaca = null;
  state.flipped = null;
  if (limitReached && leaders.length === 1) {
    state.phase = "game-over";
    state.winnerIds = leaders;
  } else {
    state.phase = "round-over";
  }
}
function applyAction(state, action, rng = Math.random) {
  const next = draft(state);
  switch (action.type) {
    // Olhada inicial: todos veem 2 das suas cartas ao mesmo tempo, cada um por
    // si. Não é um turno e não há ordem. Olhar as duas já conclui — não existe
    // confirmação: quando o último termina, a rodada começa.
    case "setup-peek": {
      const index = setupIndexOf(next, action.playerId);
      requirePhase(next, "setup");
      if (next.setupDone[index]) {
        throw new RuleError("setup-already-done", "A sua olhada do in\xEDcio da rodada j\xE1 acabou.");
      }
      if (next.setupPeeksLeft[index] <= 0) {
        throw new RuleError("no-peeks-left", "As suas olhadas do in\xEDcio da rodada j\xE1 acabaram.");
      }
      requireHiddenSlot(next.players[index], action.slot);
      next.players[index].hand[action.slot].knownByOwner = true;
      next.setupPeeksLeft[index] -= 1;
      next.log.push({ type: "setup-peek", playerId: action.playerId, slot: action.slot });
      if (next.setupPeeksLeft[index] === 0) {
        next.setupDone[index] = true;
        if (next.setupDone.every(Boolean)) beginTurns(next);
      }
      break;
    }
    // Ação 1: vira a carta do monte, que fica à vista de todos.
    case "flip": {
      requireActor(next, action);
      requirePhase(next, "turn");
      next.flipped = drawCard(next, rng);
      next.log.push({ type: "flip", playerId: action.playerId });
      next.phase = "decide";
      break;
    }
    case "keep-flipped": {
      const index = requireActor(next, action);
      requirePhase(next, "decide");
      const replaced = requireSlot(next.players[index], action.slot);
      const kept = requireFlipped(next);
      next.discardPile.push(replaced.card);
      next.players[index].hand[action.slot] = { card: kept, knownByOwner: true };
      next.flipped = null;
      next.log.push({
        type: "keep-flipped",
        playerId: action.playerId,
        slot: action.slot,
        discarded: replaced.card
      });
      next.phase = "turn-end";
      break;
    }
    case "discard-flipped": {
      requireActor(next, action);
      requirePhase(next, "decide");
      const flipped = requireFlipped(next);
      next.discardPile.push(flipped);
      next.flipped = null;
      next.log.push({ type: "discard-flipped", playerId: action.playerId, card: flipped });
      next.phase = "turn-end";
      break;
    }
    // Ação 2: avisa que vai olhar, compra e descarta obrigatoriamente, e
    // vira uma carta sua que estava para baixo. A carta olhada nunca é publicada.
    case "peek": {
      const index = requireActor(next, action);
      requirePhase(next, "turn");
      requireHiddenSlot(next.players[index], action.slot);
      next.log.push({ type: "peek-announce", playerId: action.playerId });
      const drawn = drawCard(next, rng);
      next.discardPile.push(drawn);
      next.log.push({ type: "peek-discard", playerId: action.playerId, card: drawn });
      next.players[index].hand[action.slot].knownByOwner = true;
      next.log.push({ type: "peek-reveal", playerId: action.playerId, slot: action.slot });
      next.phase = "turn-end";
      break;
    }
    // Ação 3: tira a carta do topo do descarte e põe na mão no lugar de uma carta.
    case "take-discard": {
      const index = requireActor(next, action);
      requirePhase(next, "turn");
      const replaced = requireSlot(next.players[index], action.slot);
      const taken = next.discardPile.pop();
      if (!taken) {
        throw new RuleError("empty-discard", "O descarte est\xE1 vazio.");
      }
      next.discardPile.push(replaced.card);
      next.players[index].hand[action.slot] = { card: taken, knownByOwner: true };
      next.log.push({
        type: "take-discard",
        playerId: action.playerId,
        slot: action.slot,
        taken,
        discarded: replaced.card
      });
      next.phase = "turn-end";
      break;
    }
    // Fim do turno: passar a vez ou pedir tchaca-tchaca.
    case "end-turn": {
      requireActor(next, action);
      requirePhase(next, "turn-end");
      passTurn(next);
      break;
    }
    case "tchaca": {
      requireActor(next, action);
      requirePhase(next, "turn-end");
      if (next.tchaca) {
        throw new RuleError("tchaca-already-called", "J\xE1 h\xE1 um tchaca-tchaca em andamento.");
      }
      next.tchaca = { callerId: action.playerId };
      next.log.push({ type: "tchaca", playerId: action.playerId });
      passTurn(next);
      break;
    }
    // Nova rodada: o primeiro a jogar avança uma posição, uma carta é virada
    // para o descarte e a olhada recomeça.
    case "next-round": {
      requirePhase(next, "round-over");
      next.round += 1;
      next.tchaca = null;
      next.flipped = null;
      next.roundResult = null;
      next.drawPile = deal(next.players, rng);
      startRound(next, (next.firstPlayerIndex + 1) % next.players.length);
      break;
    }
  }
  trimLog(next);
  return next;
}
function forfeitTurn(state, playerId, rng = Math.random) {
  const index = state.players.findIndex((player) => player.id === playerId);
  if (index === -1) {
    throw new RuleError("unknown-player", `Jogador desconhecido: "${playerId}".`);
  }
  const next = draft(state);
  if (next.phase === "setup") {
    if (next.setupDone[index]) {
      throw new RuleError("setup-already-done", "A sua olhada do in\xEDcio da rodada j\xE1 acabou.");
    }
    next.log.push({ type: "look-forfeit", playerId });
    const player = next.players[index];
    while (next.setupPeeksLeft[index] > 0) {
      const slots = hiddenSlots(player);
      const slot = slots[Math.floor(rng() * slots.length)];
      player.hand[slot].knownByOwner = true;
      next.setupPeeksLeft[index] -= 1;
      next.log.push({ type: "setup-peek", playerId, slot });
    }
    next.setupDone[index] = true;
    if (next.setupDone.every(Boolean)) beginTurns(next);
    trimLog(next);
    return next;
  }
  if (next.phase === "round-over" || next.phase === "game-over") {
    throw new RuleError("wrong-phase", `N\xE3o h\xE1 vez a pular na fase "${next.phase}".`);
  }
  if (index !== next.actorIndex) {
    throw new RuleError("not-your-turn", `N\xE3o \xE9 a vez de "${playerId}".`);
  }
  const discarded = next.phase === "decide" ? requireFlipped(next) : null;
  if (discarded) {
    next.discardPile.push(discarded);
    next.flipped = null;
  }
  next.log.push(
    discarded ? { type: "turn-forfeit", playerId, discarded } : { type: "turn-forfeit", playerId }
  );
  passTurn(next);
  trimLog(next);
  return next;
}

// src/engine/view.ts
function publicView(state) {
  const publicPhase = isPublicPhase(state.phase);
  const actor = state.players[state.actorIndex];
  const discardTop = state.discardPile[state.discardPile.length - 1];
  const inTurn = state.phase === "turn" || state.phase === "decide" || state.phase === "turn-end";
  const look = state.phase === "setup" ? {
    pendingIds: state.players.map((player, index) => ({ player, done: state.setupDone[index] })).filter((entry2) => !entry2.done).map((entry2) => entry2.player.id)
  } : null;
  return {
    phase: state.phase,
    round: state.round,
    scoreLimit: state.scoreLimit,
    players: state.players.map((player, index) => ({
      id: player.id,
      name: player.name,
      score: player.score,
      isActor: inTurn && index === state.actorIndex,
      knownCount: player.hand.filter((slot) => slot.knownByOwner).length
    })),
    actorId: publicPhase || state.phase === "setup" || !actor ? null : actor.id,
    look,
    drawCount: state.drawPile.length,
    discardTop: discardTop ?? null,
    discardCount: state.discardPile.length,
    tchaca: state.tchaca,
    log: state.log,
    roundResult: state.roundResult,
    history: state.history,
    winnerIds: state.winnerIds
  };
}
function viewFor(state, playerId) {
  const index = state.players.findIndex((candidate) => candidate.id === playerId);
  const player = state.players[index];
  if (!player) {
    throw new Error(`Jogador desconhecido: "${playerId}".`);
  }
  return {
    ...publicView(state),
    // A compra do monte é privada: a carta virada só aparece na visão do
    // próprio ator (durante `decide`, o ator é quem virou).
    flipped: index === state.actorIndex ? state.flipped : null,
    me: {
      id: player.id,
      name: player.name,
      score: player.score,
      hand: player.hand.map(
        (slot) => slot.knownByOwner ? { kind: "known", card: slot.card } : { kind: "hidden" }
      ),
      setupPeeksLeft: state.setupPeeksLeft[index] ?? 0,
      setupDone: state.setupDone[index] ?? false
    },
    legal: legalActions(state, playerId)
  };
}

// src/protocol/guards.ts
function isString(value) {
  return typeof value === "string";
}
function isRecord(value) {
  return typeof value === "object" && value !== null;
}
function isAction(value) {
  if (!isRecord(value) || !isString(value.type)) return false;
  switch (value.type) {
    case "setup-peek":
    case "peek":
    case "take-discard":
    case "keep-flipped":
      return isString(value.playerId) && typeof value.slot === "number";
    case "flip":
    case "discard-flipped":
    case "end-turn":
    case "tchaca":
      return isString(value.playerId);
    case "next-round":
      return true;
    default:
      return false;
  }
}
function isClientMessage(value) {
  if (!isRecord(value) || !isString(value.type)) return false;
  switch (value.type) {
    case "create":
      return isString(value.name) && (value.scoreLimit === void 0 || typeof value.scoreLimit === "number") && (value.turnSeconds === void 0 || typeof value.turnSeconds === "number");
    case "join":
      return isString(value.code) && isString(value.name);
    case "rejoin":
      return isString(value.code) && isString(value.playerId) && isString(value.token);
    case "leave":
    case "start":
    case "close-room":
      return true;
    case "action":
      return isAction(value.action);
    default:
      return false;
  }
}

// src/server/room-views.ts
function roomView(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    scoreLimit: room.scoreLimit,
    turnSeconds: room.turnSeconds,
    players: room.seats.map((seat) => ({
      id: seat.playerId,
      name: seat.name,
      connected: seat.connected
    }))
  };
}
function deadlineFor(room, playerId, now) {
  const game = room.game;
  if (!game || room.turnSeconds === 0 || !room.deadline) return null;
  const { playerId: named, endsAt } = room.deadline;
  if (named !== null) {
    return { playerId: named, endsAt, serverNow: now() };
  }
  const index = game.players.findIndex((player) => player.id === playerId);
  if (index === -1 || game.setupDone[index]) return null;
  return { playerId, endsAt, serverNow: now() };
}
function gameSyncOf(room, playerId, now) {
  if (!room.game) return null;
  return {
    table: publicView(room.game),
    view: viewFor(room.game, playerId),
    turnDeadline: deadlineFor(room, playerId, now)
  };
}
function refreshDeadline(room, now) {
  const game = room.game;
  if (!game || room.turnSeconds === 0) {
    room.deadline = null;
    return;
  }
  const ms = room.turnSeconds * 1e3;
  if (game.phase === "setup") {
    const pending = game.setupDone.some((done) => !done);
    const key2 = `setup:${game.round}`;
    if (!pending) {
      room.deadline = null;
    } else if (room.deadline?.key !== key2) {
      room.deadline = { key: key2, playerId: null, endsAt: now() + ms };
    }
    return;
  }
  const actorId = game.players[game.actorIndex]?.id;
  if (!actorId || game.phase === "round-over" || game.phase === "game-over") {
    room.deadline = null;
    return;
  }
  const key = `turn:${game.round}:${actorId}`;
  if (room.deadline?.key !== key || room.deadline?.playerId !== actorId) {
    room.deadline = { key, playerId: actorId, endsAt: now() + ms };
  }
}

// src/server/rooms.ts
var CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
var CODE_LENGTH = 4;
var MAX_ROOMS = 100;
var DEFAULT_SCORE_LIMIT = 50;
var DEFAULT_TURN_SECONDS = 30;
var NAME_MAX_LENGTH = 20;
var LOBBY_EMPTY_LIMIT_MS = 5 * 60 * 1e3;
var IN_GAME_EMPTY_LIMIT_MS = 10 * 60 * 1e3;
function cryptoRandom() {
  return randomBytes(4).readUInt32BE(0) / 2 ** 32;
}
function createRoomStore(options = {}) {
  const rng = options.rng ?? cryptoRandom;
  const scoreLimitDefault = options.scoreLimitDefault ?? DEFAULT_SCORE_LIMIT;
  const turnSecondsDefault = options.turnSecondsDefault ?? DEFAULT_TURN_SECONDS;
  const now = options.now ?? (() => Date.now());
  const rooms = /* @__PURE__ */ new Map();
  const seatByConn = /* @__PURE__ */ new Map();
  function attach(conn, room, seat) {
    seatByConn.set(conn, { room, seat });
  }
  function detach(conn) {
    seatByConn.delete(conn);
  }
  function send(conn, message) {
    conn.send(JSON.stringify(message));
  }
  function sendError(conn, code) {
    send(conn, { type: "error", code });
  }
  function broadcastSync(room, except) {
    for (const seat of room.seats) {
      if (!seat.conn || seat.conn === except) continue;
      send(seat.conn, {
        type: "sync",
        room: roomView(room),
        game: gameSyncOf(room, seat.playerId, now)
      });
    }
  }
  function sendJoinedAndSync(room, seat) {
    const conn = seat.conn;
    if (!conn) return;
    send(conn, {
      type: "joined",
      playerId: seat.playerId,
      token: seat.token,
      room: roomView(room)
    });
    send(conn, {
      type: "sync",
      room: roomView(room),
      game: gameSyncOf(room, seat.playerId, now)
    });
  }
  function newToken() {
    return randomBytes(16).toString("base64url");
  }
  function generateCode() {
    for (; ; ) {
      let code = "";
      for (let index = 0; index < CODE_LENGTH; index++) {
        code += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
      }
      if (!rooms.has(code)) return code;
    }
  }
  function trimName(name) {
    const trimmed = name.trim();
    return trimmed.length >= 1 && trimmed.length <= NAME_MAX_LENGTH ? trimmed : null;
  }
  function clampScoreLimit(value) {
    return typeof value === "number" && Number.isInteger(value) && value >= 1 ? value : scoreLimitDefault;
  }
  function clampTurnSeconds(value) {
    return typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : turnSecondsDefault;
  }
  function nextPlayerId(room) {
    for (let number = 1; number <= MAX_PLAYERS; number++) {
      const id = `p${number}`;
      if (!room.seats.some((seat) => seat.playerId === id)) return id;
    }
    throw new Error("N\xE3o h\xE1 lugar livre numa sala que deveria ter vaga.");
  }
  function markConnected(room) {
    room.lastConnectedAt = now();
    room.emptySince = null;
  }
  function markDisconnected(room) {
    if (!room.seats.some((seat) => seat.conn)) room.emptySince = now();
  }
  function handleCreate(conn, message) {
    if (seatByConn.has(conn)) {
      sendError(conn, "invalid-message");
      return;
    }
    const name = trimName(message.name);
    if (!name) {
      sendError(conn, "bad-name");
      return;
    }
    if (rooms.size >= MAX_ROOMS) {
      conn.close(1013, "servidor cheio");
      return;
    }
    const seat = { playerId: "p1", name, token: newToken(), connected: true, conn };
    const room = {
      code: generateCode(),
      hostId: seat.playerId,
      scoreLimit: clampScoreLimit(message.scoreLimit),
      turnSeconds: clampTurnSeconds(message.turnSeconds),
      seats: [seat],
      game: null,
      deadline: null,
      lastConnectedAt: now(),
      emptySince: null
    };
    rooms.set(room.code, room);
    attach(conn, room, seat);
    sendJoinedAndSync(room, seat);
  }
  function handleJoin(conn, message) {
    if (seatByConn.has(conn)) {
      sendError(conn, "invalid-message");
      return;
    }
    const room = rooms.get(message.code.trim().toUpperCase());
    if (!room) {
      sendError(conn, "room-not-found");
      return;
    }
    if (room.game && room.game.phase !== "game-over") {
      sendError(conn, "already-started");
      return;
    }
    if (room.seats.length >= MAX_PLAYERS) {
      sendError(conn, "room-full");
      return;
    }
    const name = trimName(message.name);
    if (!name) {
      sendError(conn, "bad-name");
      return;
    }
    const lower = name.toLowerCase();
    if (room.seats.some((seat2) => seat2.name.toLowerCase() === lower)) {
      sendError(conn, "name-taken");
      return;
    }
    const seat = {
      playerId: nextPlayerId(room),
      name,
      token: newToken(),
      connected: true,
      conn
    };
    room.seats.push(seat);
    markConnected(room);
    attach(conn, room, seat);
    sendJoinedAndSync(room, seat);
    broadcastSync(room, conn);
  }
  function handleRejoin(conn, message) {
    if (seatByConn.has(conn)) {
      sendError(conn, "invalid-message");
      return;
    }
    const room = rooms.get(message.code.trim().toUpperCase());
    if (!room) {
      sendError(conn, "room-not-found");
      return;
    }
    const seat = room.seats.find((candidate) => candidate.playerId === message.playerId);
    if (!seat || seat.token !== message.token) {
      sendError(conn, "bad-token");
      return;
    }
    if (seat.conn && seat.conn !== conn) {
      const replaced = seat.conn;
      detach(replaced);
      replaced.close(4e3, "substitu\xEDdo");
    }
    seat.conn = conn;
    seat.connected = true;
    markConnected(room);
    attach(conn, room, seat);
    sendJoinedAndSync(room, seat);
    broadcastSync(room, conn);
  }
  function handleLeave(conn) {
    const session = seatByConn.get(conn);
    if (!session) {
      sendError(conn, "not-in-room");
      return;
    }
    const { room, seat } = session;
    detach(conn);
    seat.conn = null;
    if (room.game) {
      seat.connected = false;
      room.game = forfeitPendingTurn(room.game, seat.playerId);
      const remaining = room.seats.filter((other) => other.conn !== null);
      if (remaining.length < MIN_PLAYERS) {
        for (const other of remaining) {
          if (other.conn) sendError(other.conn, "room-closed");
        }
        destroyRoom(room);
        return;
      }
      refreshDeadline(room, now);
    } else {
      room.seats = room.seats.filter((other) => other !== seat);
      if (room.seats.length === 0) {
        destroyRoom(room);
        return;
      }
      if (room.hostId === seat.playerId) room.hostId = room.seats[0].playerId;
    }
    markDisconnected(room);
    broadcastSync(room);
  }
  function forfeitPendingTurn(game, playerId) {
    const index = game.players.findIndex((player) => player.id === playerId);
    if (index === -1) return game;
    if (game.phase === "setup") {
      return game.setupDone[index] ? game : forfeitTurn(game, playerId);
    }
    if ((game.phase === "turn" || game.phase === "decide" || game.phase === "turn-end") && game.actorIndex === index) {
      return forfeitTurn(game, playerId);
    }
    return game;
  }
  function handleCloseRoom(conn) {
    const session = seatByConn.get(conn);
    if (!session) {
      sendError(conn, "not-in-room");
      return;
    }
    const { room, seat } = session;
    if (room.hostId !== seat.playerId) {
      sendError(conn, "not-host");
      return;
    }
    for (const other of room.seats) {
      if (other.conn) sendError(other.conn, "room-closed");
    }
    destroyRoom(room);
  }
  function handleStart(conn) {
    const session = seatByConn.get(conn);
    if (!session) {
      sendError(conn, "not-in-room");
      return;
    }
    const { room, seat } = session;
    if (seat.playerId !== room.hostId) {
      sendError(conn, "not-host");
      return;
    }
    if (room.seats.length < MIN_PLAYERS) {
      sendError(conn, "not-enough-players");
      return;
    }
    if (room.game && room.game.phase !== "game-over") {
      sendError(conn, "already-started");
      return;
    }
    room.game = createGame(
      {
        players: room.seats.map(({ playerId, name }) => ({ id: playerId, name })),
        scoreLimit: room.scoreLimit
      },
      rng
    );
    refreshDeadline(room, now);
    broadcastSync(room);
  }
  function handleAction(conn, action) {
    const session = seatByConn.get(conn);
    if (!session) {
      sendError(conn, "not-in-room");
      return;
    }
    const { room, seat } = session;
    const game = room.game;
    if (!game) {
      sendError(conn, "not-in-room");
      return;
    }
    const owned = action.type === "next-round" ? { type: "next-round" } : { ...action, playerId: seat.playerId };
    try {
      room.game = applyAction(game, owned, rng);
    } catch {
      sendError(conn, "game-error");
      return;
    }
    refreshDeadline(room, now);
    broadcastSync(room);
  }
  function handleMessage(conn, raw) {
    let message;
    try {
      message = JSON.parse(raw);
    } catch {
      sendError(conn, "invalid-message");
      return;
    }
    if (!isClientMessage(message)) {
      sendError(conn, "invalid-message");
      return;
    }
    try {
      switch (message.type) {
        case "create":
          handleCreate(conn, message);
          break;
        case "join":
          handleJoin(conn, message);
          break;
        case "rejoin":
          handleRejoin(conn, message);
          break;
        case "leave":
          handleLeave(conn);
          break;
        case "close-room":
          handleCloseRoom(conn);
          break;
        case "start":
          handleStart(conn);
          break;
        case "action":
          handleAction(conn, message.action);
          break;
      }
    } catch {
      sendError(conn, "invalid-message");
    }
  }
  function handleDisconnect(conn) {
    const session = seatByConn.get(conn);
    if (!session) return;
    const { room, seat } = session;
    if (seat.conn !== conn) return;
    detach(conn);
    seat.conn = null;
    seat.connected = false;
    markDisconnected(room);
    broadcastSync(room);
  }
  function destroyRoom(room) {
    rooms.delete(room.code);
    for (const seat of room.seats) {
      if (!seat.conn) continue;
      detach(seat.conn);
      seat.conn.close(4001, "sala encerrada");
      seat.conn = null;
      seat.connected = false;
    }
  }
  function sweep() {
    const instant = now();
    for (const room of [...rooms.values()]) {
      if (room.emptySince === null) continue;
      const limit = room.game ? IN_GAME_EMPTY_LIMIT_MS : LOBBY_EMPTY_LIMIT_MS;
      if (instant - room.emptySince > limit) destroyRoom(room);
    }
  }
  function checkDeadlines() {
    const instant = now();
    for (const room of [...rooms.values()]) {
      const game = room.game;
      if (!game || room.turnSeconds === 0) continue;
      if (!room.deadline || room.deadline.endsAt > instant) continue;
      try {
        if (room.deadline.playerId === null) {
          let current = game;
          while (current.phase === "setup") {
            const index = current.setupDone.findIndex((done) => !done);
            if (index === -1) break;
            current = forfeitTurn(current, current.players[index].id);
          }
          room.game = current;
        } else {
          const actor = game.players[game.actorIndex];
          if (room.deadline.playerId === actor?.id) {
            room.game = forfeitTurn(game, room.deadline.playerId);
          }
        }
      } catch {
      }
      refreshDeadline(room, now);
      broadcastSync(room);
    }
  }
  return {
    handleMessage,
    handleDisconnect,
    sweep,
    checkDeadlines,
    getRoom: (code) => rooms.get(code.trim().toUpperCase()),
    rooms: () => [...rooms.values()]
  };
}

// src/server/session.ts
import { WebSocket } from "ws";
function createRateLimiter(options = {}) {
  const limit = options.limit ?? 20;
  const windowMs = options.windowMs ?? 1e3;
  const now = options.now ?? (() => Date.now());
  let hits = [];
  return {
    allow() {
      const instant = now();
      hits = hits.filter((hit) => instant - hit < windowMs);
      if (hits.length >= limit) return false;
      hits.push(instant);
      return true;
    },
    reset() {
      hits = [];
    }
  };
}
function rawToText(raw) {
  if (Array.isArray(raw)) return Buffer.concat(raw).toString("utf8");
  if (raw instanceof ArrayBuffer) return Buffer.from(raw).toString("utf8");
  return raw.toString("utf8");
}
function asConnection(socket) {
  return {
    send(payload) {
      if (socket.readyState !== WebSocket.OPEN) return;
      socket.send(payload);
    },
    close(code, reason) {
      socket.close(code, reason);
    }
  };
}
function attachSession(store, socket, limiter = createRateLimiter()) {
  const conn = asConnection(socket);
  socket.on("message", (...args) => {
    if (!limiter.allow()) return;
    store.handleMessage(conn, rawToText(args[0]));
  });
  socket.on("close", () => {
    limiter.reset();
    store.handleDisconnect(conn);
  });
  return conn;
}

// src/server/main.ts
var MAX_CONNECTIONS = 300;
var SERVER_FULL_CODE = 1013;
var HEARTBEAT_MS = 3e4;
var MAX_PAYLOAD_BYTES = 4 * 1024;
var TICK_MS = 1e3;
async function startServer(options = {}) {
  const store = createRoomStore();
  const serveStatic = existsSync("dist") ? sirv("dist", { single: true }) : null;
  const http = createServer((request, response) => {
    const path = request.url?.split("?")[0] ?? "";
    if (path === "/healthz") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.end("ok");
      return;
    }
    if (!serveStatic) {
      response.writeHead(404, { "content-type": "text/plain" });
      response.end("sem build do cliente; rode `npm run build`");
      return;
    }
    serveStatic(request, response, () => {
      response.writeHead(404, { "content-type": "text/plain" });
      response.end("n\xE3o encontrado");
    });
  });
  const wss = new WebSocketServer({ server: http, maxPayload: MAX_PAYLOAD_BYTES });
  const alive = /* @__PURE__ */ new WeakSet();
  let connections = 0;
  wss.on("connection", (socket) => {
    if (connections >= MAX_CONNECTIONS) {
      socket.close(SERVER_FULL_CODE, "servidor cheio");
      return;
    }
    connections += 1;
    alive.add(socket);
    attachSession(store, socket);
    socket.on("pong", () => alive.add(socket));
    socket.on("close", () => {
      connections -= 1;
    });
  });
  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      if (!alive.has(socket)) {
        socket.terminate();
        continue;
      }
      alive.delete(socket);
      socket.ping();
    }
  }, HEARTBEAT_MS);
  heartbeat.unref();
  const ticker = setInterval(() => {
    store.sweep();
    store.checkDeadlines();
  }, TICK_MS);
  ticker.unref();
  const envPort = Number(process.env.PORT);
  const port = options.port ?? (Number.isInteger(envPort) && envPort > 0 ? envPort : 8787);
  await new Promise((resolve, reject) => {
    http.once("error", reject);
    http.listen(port, () => resolve());
  });
  return {
    port: http.address().port,
    close() {
      clearInterval(heartbeat);
      clearInterval(ticker);
      for (const socket of wss.clients) socket.terminate();
      return new Promise((resolve, reject) => {
        wss.close(() => {
          http.closeIdleConnections();
          http.close((error) => error ? reject(error) : resolve());
        });
      });
    }
  };
}
var entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === entry) {
  startServer().then((server) => {
    console.log(`tchaca-tchaca: servidor na porta ${server.port}`);
  });
}
export {
  startServer
};

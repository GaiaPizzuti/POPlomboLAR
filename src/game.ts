export const BOARD_SIZE = 90;
export const SPECIAL_EVERY = 10;
export const SPECIAL_OPTIONS = 3;

export const NUMBERS: readonly number[] = Array.from(
  { length: BOARD_SIZE },
  (_, index) => index + 1,
);

export type Rng = () => number;

export type NormalDraw = {
  kind: "normal";
  number: number;
};

export type SpecialDraw = {
  kind: "special";
  number: number;
  offered: [number, number, number];
};

export type Draw = NormalDraw | SpecialDraw;

export type Trio = [number, number, number];

export type GameState = {
  remaining: number[];
  history: Draw[];
  normalCount: number;
  pending: Trio | null;
};

export function createGame(): GameState {
  return {
    remaining: [...NUMBERS],
    history: [],
    normalCount: 0,
    pending: null,
  };
}

export function canDraw(state: GameState): boolean {
  return state.pending === null && state.remaining.length > 0;
}

export function nextDrawIsSpecial(state: GameState): boolean {
  return (
    state.pending === null &&
    state.normalCount >= SPECIAL_EVERY &&
    state.remaining.length >= SPECIAL_OPTIONS
  );
}

export function lastDraw(state: GameState): Draw | null {
  return state.history.at(-1) ?? null;
}

export function draw(state: GameState, rng: Rng = Math.random): GameState {
  if (!canDraw(state)) return state;

  if (nextDrawIsSpecial(state)) {
    const pending = asTrio(
      takeRandom(state.remaining, SPECIAL_OPTIONS, rng).sort((a, b) => a - b),
    );
    const reserved = new Set<number>(pending);
    return {
      ...state,
      remaining: state.remaining.filter((number) => !reserved.has(number)),
      pending,
    };
  }

  const [number] = takeRandom(state.remaining, 1, rng);
  return {
    ...state,
    remaining: state.remaining.filter((candidate) => candidate !== number),
    history: [...state.history, { kind: "normal", number }],
    normalCount: state.normalCount + 1,
  };
}

export function chooseSpecial(state: GameState, number: number): GameState {
  if (!state.pending || !state.pending.includes(number)) return state;

  const returned = state.pending.filter((candidate) => candidate !== number);
  return {
    remaining: sortNumbers([...state.remaining, ...returned]),
    history: [
      ...state.history,
      { kind: "special", number, offered: state.pending },
    ],
    normalCount: 0,
    pending: null,
  };
}

export function undo(state: GameState): GameState {
  if (state.pending) {
    return {
      ...state,
      remaining: sortNumbers([...state.remaining, ...state.pending]),
      pending: null,
    };
  }

  const last = lastDraw(state);
  if (!last) return state;

  const history = state.history.slice(0, -1);
  return {
    remaining: sortNumbers([...state.remaining, last.number]),
    history,
    normalCount: normalsSinceSpecial(history),
    pending: null,
  };
}

export function isBoardNumber(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= BOARD_SIZE
  );
}

export function isCoherent(value: unknown): value is GameState {
  if (!value || typeof value !== "object") return false;

  const candidate = value as GameState;
  if (!Array.isArray(candidate.remaining) || !Array.isArray(candidate.history)) {
    return false;
  }
  if (
    typeof candidate.normalCount !== "number" ||
    !Number.isInteger(candidate.normalCount) ||
    candidate.normalCount < 0
  ) {
    return false;
  }
  if (!isPending(candidate.pending)) return false;

  const seen = new Set<number>();
  for (const number of candidate.remaining) {
    if (!isBoardNumber(number) || seen.has(number)) return false;
    seen.add(number);
  }

  let normalsSinceSpecial = 0;
  for (const entry of candidate.history) {
    if (!isDraw(entry) || seen.has(entry.number)) return false;
    seen.add(entry.number);
    normalsSinceSpecial = entry.kind === "special" ? 0 : normalsSinceSpecial + 1;
  }

  if (candidate.pending) {
    for (const number of candidate.pending) {
      if (seen.has(number)) return false;
      seen.add(number);
    }
  }

  return seen.size === BOARD_SIZE && normalsSinceSpecial === candidate.normalCount;
}

function isTrio(value: unknown): value is Trio {
  return (
    Array.isArray(value) &&
    value.length === SPECIAL_OPTIONS &&
    new Set(value).size === SPECIAL_OPTIONS &&
    value.every(isBoardNumber)
  );
}

function isPending(value: unknown): value is Trio | null {
  return value === null || isTrio(value);
}

function isDraw(value: unknown): value is Draw {
  if (!value || typeof value !== "object") return false;
  const draw = value as Draw;
  if (!isBoardNumber(draw.number)) return false;
  if (draw.kind === "normal") return true;
  if (draw.kind !== "special" || !isTrio(draw.offered)) return false;
  return draw.offered.includes(draw.number);
}

function normalsSinceSpecial(history: readonly Draw[]): number {
  let count = 0;
  for (const entry of history) {
    count = entry.kind === "special" ? 0 : count + 1;
  }
  return count;
}

function takeRandom(pool: readonly number[], count: number, rng: Rng): number[] {
  const copy = [...pool];
  const picked: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const slot = Math.min(copy.length - 1, Math.floor(rng() * copy.length));
    const [number] = copy.splice(slot, 1);
    picked.push(number);
  }
  return picked;
}

function asTrio(numbers: number[]): Trio {
  return [numbers[0], numbers[1], numbers[2]];
}

function sortNumbers(numbers: number[]): number[] {
  return [...numbers].sort((a, b) => a - b);
}

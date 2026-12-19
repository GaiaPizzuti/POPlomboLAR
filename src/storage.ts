import { createGame, isCoherent, type GameState } from "./game";

const STORAGE_KEY = "poplombolar-game";
const VERSION = 1;

type SavedGame = {
  version: number;
  state: GameState;
};

export function loadGame(): GameState {
  const storage = browserStorage();
  if (!storage) return createGame();

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createGame();
    const parsed: unknown = JSON.parse(raw);
    if (!isSavedGame(parsed)) return createGame();
    return parsed.state;
  } catch {
    return createGame();
  }
}

export function saveGame(state: GameState): void {
  const storage = browserStorage();
  if (!storage) return;
  const payload: SavedGame = { version: VERSION, state };
  storage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function isSavedGame(value: unknown): value is SavedGame {
  if (!value || typeof value !== "object") return false;
  const saved = value as SavedGame;
  return saved.version === VERSION && isCoherent(saved.state);
}

export function subscribeGame(onChange: () => void): () => void {
  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY || event.key === null) onChange();
  }

  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

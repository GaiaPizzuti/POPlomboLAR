export type StageView = "board" | "slide";

export type StageState = {
  view: StageView;
  page: number | null;
  pdfName: string | null;
  pdfPages: number;
};

const STORAGE_KEY = "poplombolar-stage";
const CHANNEL_NAME = "poplombolar-stage";
const VERSION = 1;

type SavedStage = {
  version: number;
  state: StageState;
};

type StageMessage =
  | { type: "stage"; state: StageState }
  | { type: "pdf" };

export function createStage(): StageState {
  return {
    view: "board",
    page: null,
    pdfName: null,
    pdfPages: 0,
  };
}

export function loadStage(): StageState {
  const storage = browserStorage();
  if (!storage) return createStage();

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createStage();
    const parsed: unknown = JSON.parse(raw);
    if (!isSavedStage(parsed)) return createStage();
    return parsed.state;
  } catch {
    return createStage();
  }
}

export function saveStage(state: StageState): void {
  const storage = browserStorage();
  if (storage) {
    const payload: SavedStage = { version: VERSION, state };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }
  postMessage({ type: "stage", state });
}

export function announcePdfChange(): void {
  postMessage({ type: "pdf" });
}

export function showBoard(current: StageState): StageState {
  return { ...current, view: "board" };
}

export function showSlide(current: StageState, page: number): StageState {
  if (!Number.isInteger(page) || page < 1 || page > current.pdfPages) {
    return current;
  }
  return { ...current, view: "slide", page };
}

export function withPdf(pdfName: string | null, pdfPages: number): StageState {
  return {
    view: "board",
    page: pdfPages > 0 ? 1 : null,
    pdfName,
    pdfPages,
  };
}

export function subscribeStage(onChange: () => void): () => void {
  return subscribeChannel("stage", onChange, true);
}

export function subscribePdf(onChange: () => void): () => void {
  return subscribeChannel("pdf", onChange, false);
}

function subscribeChannel(
  type: StageMessage["type"],
  onChange: () => void,
  watchStorage: boolean,
): () => void {
  const channel = openChannel();

  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY || event.key === null) onChange();
  }

  function onMessage(event: MessageEvent<StageMessage>) {
    if (event.data?.type === type) onChange();
  }

  if (watchStorage) window.addEventListener("storage", onStorage);
  channel?.addEventListener("message", onMessage);

  return () => {
    if (watchStorage) window.removeEventListener("storage", onStorage);
    channel?.removeEventListener("message", onMessage);
    channel?.close();
  };
}

function isSavedStage(value: unknown): value is SavedStage {
  if (!value || typeof value !== "object") return false;
  const saved = value as SavedStage;
  return saved.version === VERSION && isStageState(saved.state);
}

function isStageState(value: unknown): value is StageState {
  if (!value || typeof value !== "object") return false;
  const state = value as StageState;
  if (state.view !== "board" && state.view !== "slide") return false;
  if (state.page !== null && (!Number.isInteger(state.page) || state.page < 1)) {
    return false;
  }
  if (state.pdfName !== null && typeof state.pdfName !== "string") return false;
  if (!Number.isInteger(state.pdfPages) || state.pdfPages < 0) return false;
  if (state.view === "slide") {
    return (
      state.page !== null &&
      state.pdfPages > 0 &&
      state.page <= state.pdfPages
    );
  }
  return true;
}

function postMessage(message: StageMessage): void {
  const channel = openChannel();
  channel?.postMessage(message);
  channel?.close();
}

function openChannel(): BroadcastChannel | null {
  try {
    return new BroadcastChannel(CHANNEL_NAME);
  } catch {
    return null;
  }
}

function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

import { SOUNDS_STORE, openDb, requestToPromise } from "./idb";

export type SoundOrigin = "bundled" | "file";

export type StoredSound = {
  id: string;
  name: string;
  mime: string;
  bytes?: ArrayBuffer;
  url?: string;
  origin: SoundOrigin;
  addedAt: number;
};

export const BUNDLED_SOUNDS = [
  { id: "bundled-applausi", name: "Applausi", file: "applausi.wav" },
  { id: "bundled-suspense", name: "Suspense", file: "suspanse audio.wav" },
  { id: "bundled-alarm", name: "Allarme", file: "alarm.wav" },
  { id: "bundled-fail", name: "Fail", file: "fail.wav" },
  { id: "bundled-fail2", name: "Fail 2", file: "fail2.wav" },
  { id: "bundled-no-risposta", name: "No risposta", file: "NoRisposta.wav" },
] as const;

const REMOVED_KEY = "poplombolar-sounds-removed";

export async function loadSoundboard(): Promise<StoredSound[]> {
  const uploaded = await loadSounds();
  return [...bundledSounds(), ...uploaded];
}

export async function loadSounds(): Promise<StoredSound[]> {
  const db = await openDb();
  if (!db) return [];

  try {
    const records = await requestToPromise<StoredSound[]>(
      db.transaction(SOUNDS_STORE, "readonly").objectStore(SOUNDS_STORE).getAll(),
    );
    return records
      .filter(isStoredSound)
      .map((record) => ({ ...record, origin: "file" as const }))
      .sort((left, right) => left.addedAt - right.addedAt);
  } catch {
    return [];
  } finally {
    db.close();
  }
}

export async function saveSound(sound: StoredSound): Promise<void> {
  const db = await openDb();
  if (!db) throw new Error("Archivio suoni non disponibile");

  try {
    await requestToPromise(
      db.transaction(SOUNDS_STORE, "readwrite").objectStore(SOUNDS_STORE).put(sound),
    );
  } finally {
    db.close();
  }
}

export async function deleteSound(id: string): Promise<void> {
  if (isBundledSound(id)) {
    rememberRemoved(id);
    return;
  }

  const db = await openDb();
  if (!db) return;

  try {
    await requestToPromise(
      db.transaction(SOUNDS_STORE, "readwrite").objectStore(SOUNDS_STORE).delete(id),
    );
  } finally {
    db.close();
  }
}

function bundledSounds(): StoredSound[] {
  const removed = removedBundled();
  return BUNDLED_SOUNDS.filter((sound) => !removed.has(sound.id)).map((sound, index) => ({
    id: sound.id,
    name: sound.name,
    mime: "audio/wav",
    url: `/sounds/${encodeURIComponent(sound.file)}`,
    origin: "bundled",
    addedAt: index,
  }));
}

function isBundledSound(id: string): boolean {
  return BUNDLED_SOUNDS.some((sound) => sound.id === id);
}

function removedBundled(): Set<string> {
  try {
    const raw = window.localStorage.getItem(REMOVED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : []);
  } catch {
    return new Set();
  }
}

function rememberRemoved(id: string): void {
  const removed = removedBundled();
  removed.add(id);
  try {
    window.localStorage.setItem(REMOVED_KEY, JSON.stringify([...removed]));
  } catch {
    // Ignore storage failures; the pad still disappears for this session.
  }
}

function isStoredSound(value: StoredSound): boolean {
  return Boolean(
    value &&
      typeof value.id === "string" &&
      typeof value.name === "string" &&
      typeof value.mime === "string" &&
      value.bytes instanceof ArrayBuffer &&
      typeof value.addedAt === "number",
  );
}

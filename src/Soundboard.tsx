import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { deleteSound, loadSoundboard, saveSound, type StoredSound } from "./soundStore";

const VOLUME_KEY = "poplombolar-volume";
const ACCEPT = "audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.webm";

type Player = {
  audio: HTMLAudioElement;
  url: string;
};

export function Soundboard() {
  const inputRef = useRef<HTMLInputElement>(null);
  const playersRef = useRef(new Map<string, Player>());
  const [sounds, setSounds] = useState<StoredSound[]>([]);
  const [playing, setPlaying] = useState<string[]>([]);
  const [volume, setVolume] = useState(loadVolume);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void loadSoundboard().then(setSounds);
  }, []);

  useEffect(() => {
    saveVolume(volume);
    for (const player of playersRef.current.values()) {
      player.audio.volume = volume;
    }
  }, [volume]);

  useEffect(() => {
    const players = playersRef.current;
    return () => {
      for (const player of players.values()) stopPlayer(player);
      players.clear();
    };
  }, []);

  async function onFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    setLoading(true);
    setError(null);
    try {
      const next: StoredSound[] = [];
      for (const file of files) {
        if (!isAudioFile(file)) {
          throw new Error("formato");
        }
        next.push({
          id: crypto.randomUUID(),
          name: labelFromFile(file.name),
          mime: file.type || "audio/mpeg",
          bytes: await file.arrayBuffer(),
          origin: "file",
          addedAt: Date.now() + next.length,
        });
      }
      for (const sound of next) await saveSound(sound);
      setSounds((current) => [...current, ...next]);
    } catch {
      setError("Non riesco a leggere uno di questi file audio.");
    } finally {
      setLoading(false);
    }
  }

  function play(sound: StoredSound) {
    const players = playersRef.current;
    let player = players.get(sound.id);
    if (!player) {
      const objectUrl = sound.url
        ? null
        : URL.createObjectURL(new Blob([sound.bytes ?? new ArrayBuffer(0)], { type: sound.mime }));
      const audio = new Audio(sound.url ?? objectUrl ?? "");
      audio.volume = volume;
      audio.addEventListener("ended", () => {
        setPlaying((current) => current.filter((id) => id !== sound.id));
      });
      player = { audio, url: objectUrl ?? "" };
      players.set(sound.id, player);
    }

    player.audio.currentTime = 0;
    void player.audio.play().then(
      () => {
        setPlaying((current) =>
          current.includes(sound.id) ? current : [...current, sound.id],
        );
      },
      () => {
        setError("Il browser ha bloccato la riproduzione. Clicca di nuovo il tasto.");
      },
    );
  }

  function stopAll() {
    for (const player of playersRef.current.values()) {
      player.audio.pause();
      player.audio.currentTime = 0;
    }
    setPlaying([]);
  }

  async function remove(sound: StoredSound) {
    const player = playersRef.current.get(sound.id);
    if (player) {
      stopPlayer(player);
      playersRef.current.delete(sound.id);
    }
    await deleteSound(sound.id);
    setSounds((current) => current.filter((entry) => entry.id !== sound.id));
    setPlaying((current) => current.filter((id) => id !== sound.id));
  }

  return (
    <section className="soundboard" aria-labelledby="soundboard-title">
      <div className="sound-head">
        <div>
          <h2 id="soundboard-title">Soundboard</h2>
          <p className="caption">
            {sounds.length === 0
              ? "Carica i suoni della serata."
              : `${sounds.length} ${sounds.length === 1 ? "suono" : "suoni"}`}
          </p>
        </div>
        <label className="volume">
          <span>Volume</span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={volume}
            onChange={(event) => setVolume(Number(event.target.value))}
          />
        </label>
        <div className="slide-actions">
          <button type="button" onClick={() => inputRef.current?.click()} disabled={loading}>
            {sounds.length === 0 ? "Carica suoni" : "Aggiungi suoni"}
          </button>
          <button type="button" onClick={stopAll} disabled={playing.length === 0}>
            Stop
          </button>
        </div>
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept={ACCEPT}
          multiple
          onChange={(event) => void onFiles(event)}
        />
      </div>

      {error && <p className="slide-error">{error}</p>}

      {sounds.length > 0 ? (
        <ul className="sound-list">
          {sounds.map((sound) => {
            const active = playing.includes(sound.id);
            return (
              <li key={sound.id} className={active ? "sound-pad active" : "sound-pad"}>
                <button
                  type="button"
                  className="sound-play"
                  onClick={() => play(sound)}
                  aria-pressed={active}
                  aria-label={`Riproduci ${sound.name}`}
                >
                  {sound.name}
                </button>
                <button
                  type="button"
                  className="sound-remove"
                  onClick={() => void remove(sound)}
                  aria-label={`Togli ${sound.name}`}
                >
                  Togli
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="caption">Nessun suono caricato.</p>
      )}
    </section>
  );
}

function isAudioFile(file: File): boolean {
  if (file.type.startsWith("audio/")) return true;
  return /\.(mp3|wav|ogg|m4a|aac|flac|webm)$/i.test(file.name);
}

function labelFromFile(name: string): string {
  return name.replace(/\.[^.]+$/, "").trim() || name;
}

function stopPlayer(player: Player): void {
  player.audio.pause();
  player.audio.src = "";
  if (player.url) URL.revokeObjectURL(player.url);
}

function loadVolume(): number {
  try {
    const raw = window.localStorage.getItem(VOLUME_KEY);
    const value = raw === null ? 0.8 : Number(raw);
    return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.8;
  } catch {
    return 0.8;
  }
}

function saveVolume(volume: number): void {
  try {
    window.localStorage.setItem(VOLUME_KEY, String(volume));
  } catch {
    // Ignore storage failures; volume still applies for this session.
  }
}

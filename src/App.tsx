import { useEffect, useRef, useState } from "react";
import {
  NUMBERS,
  SPECIAL_EVERY,
  canDraw,
  chooseSpecial,
  createGame,
  draw,
  lastDraw,
  nextDrawIsSpecial,
  undo,
  type GameState,
} from "./game";
import { ensureBundledPdf, loadStoredPdf } from "./pdfStore";
import { SlidePanel } from "./SlidePanel";
import { Soundboard } from "./Soundboard";
import { announcePdfChange, loadStage, saveStage, withPdf } from "./stage";
import { loadGame, saveGame } from "./storage";

export function App() {
  const [state, setState] = useState(loadGame);
  const [stage, setStage] = useState(loadStage);
  const [confirmReset, setConfirmReset] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const historyRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    saveGame(state);
  }, [state]);

  useEffect(() => {
    saveStage(stage);
  }, [stage]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const before = await loadStoredPdf();
      const pdf = await ensureBundledPdf();
      if (cancelled || !pdf) return;
      setStage((current) => {
        if (current.pdfName === pdf.name && current.pdfPages === pdf.pageCount) {
          return current;
        }
        if (current.pdfName && current.pdfName !== pdf.name) return current;
        return withPdf(pdf.name, pdf.pageCount);
      });
      if (!before || before.name !== pdf.name || before.pageCount !== pdf.pageCount) {
        announcePdfChange();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const list = historyRef.current;
    if (!list) return;
    list.scrollLeft = list.scrollWidth;
  }, [state.history.length]);

  useEffect(() => {
    if (confirmReset) cancelRef.current?.focus();
  }, [confirmReset]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (confirmReset) {
        setConfirmReset(false);
        return;
      }
      if (state.pending) setState((current) => undo(current));
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmReset, state.pending]);

  function onReset() {
    setState(createGame());
    setConfirmReset(false);
  }

  function openPublicScreen() {
    const url = new URL(window.location.href);
    url.searchParams.set("schermo", "1");
    window.open(url.toString(), "poplombolar-schermo");
  }

  const last = lastDraw(state);
  const extracted = new Set(state.history.map((entry) => entry.number));
  const dirty = state.history.length > 0 || state.pending !== null;
  const filled = Math.min(state.normalCount, SPECIAL_EVERY);
  const specialDue = nextDrawIsSpecial(state) || state.pending !== null;

  return (
    <div className="app">
      <header>
        <div className="brand">
          <p className="wordmark">Poplar</p>
          <h1>Tombola</h1>
        </div>
        <div className="stat">
          <strong>{state.remaining.length}</strong>
          <span>
            {state.pending ? "nel sacchetto, 3 in scelta" : "nel sacchetto"}
          </span>
        </div>
        <div className="stat">
          <strong>{state.history.length}</strong>
          <span>{state.history.length === 1 ? "estratto" : "estratti"}</span>
        </div>
        <div className={specialDue ? "progress due" : "progress"}>
          <div className="dots" aria-hidden="true">
            {Array.from({ length: SPECIAL_EVERY }, (_, index) => (
              <span key={index} className={index < filled ? "dot is-filled" : "dot"} />
            ))}
          </div>
          <p>{progressLabel(state)}</p>
        </div>
        <button type="button" className="screen-link" onClick={openPublicScreen}>
          Apri schermo
        </button>
      </header>

      <section className="caller" aria-live="polite">
        {state.pending ? (
          <>
            <div className="caller-copy">
              <p className="eyebrow">Estrazione speciale</p>
              <h2 id="special-title">Scegli quale numero estrarre</h2>
              <p className="hint">
                Gli altri due restano nel sacchetto e potranno uscire più avanti.
              </p>
            </div>
            <div className="options">
              {state.pending.map((number) => (
                <button
                  key={number}
                  type="button"
                  className="ball ball-small"
                  onClick={() => setState((current) => chooseSpecial(current, number))}
                  aria-label={`Estrai il ${number}. Gli altri due restano nel sacchetto`}
                >
                  {number}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="caller-now">
            <p className="eyebrow">
              {last ? (last.kind === "special" ? "Speciale" : "Normale") : "In attesa"}
            </p>
            <div
              key={last ? `${last.kind}-${last.number}` : "empty"}
              className={last ? "ball pop" : "ball ball-empty"}
              aria-hidden="true"
            >
              {last ? last.number : ""}
            </div>
            <p className="hint">
              {last
                ? `Ultimo numero: ${last.number}`
                : "Nessun numero estratto"}
            </p>
          </div>
        )}

        <div className="caller-actions">
          <button
            type="button"
            className={nextDrawIsSpecial(state) ? "draw due" : "draw"}
            onClick={() => setState((current) => draw(current))}
            disabled={!canDraw(state)}
          >
            {drawLabel(state)}
          </button>
          <div className="secondary">
            <button
              type="button"
              onClick={() => setState((current) => undo(current))}
              disabled={!state.pending && state.history.length === 0}
            >
              {state.pending ? "Annulla scelta" : "Annulla ultima"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              disabled={!dirty}
            >
              Nuova partita
            </button>
          </div>
        </div>
      </section>

      <main className="stage">
        <section className="board-panel" aria-labelledby="board-title">
          <div className="panel-head">
            <h2 id="board-title">Tabellone</h2>
            <p className="caption">Le caselle nere sono uscite. L’ultima è oliva.</p>
          </div>
          <div className="board" role="grid" aria-label="Numeri da 1 a 90">
            {NUMBERS.map((number) => {
              const drawn = extracted.has(number);
              const current = last?.number === number;
              const className = drawn ? (current ? "cell drawn last" : "cell drawn") : "cell";
              return (
                <div
                  key={number}
                  role="gridcell"
                  className={className}
                  aria-current={current ? "true" : undefined}
                  aria-label={drawn ? `${number}, estratto` : `${number}, non estratto`}
                >
                  {number}
                </div>
              );
            })}
          </div>
        </section>

        <SlidePanel stage={stage} onStage={setStage} />
      </main>

      <Soundboard />

      <section className="history-panel" aria-labelledby="history-title">
        <h2 id="history-title">Cronologia</h2>
        {state.history.length === 0 ? (
          <p className="caption">I numeri estratti compariranno qui, in ordine.</p>
        ) : (
          <ol className="history" ref={historyRef}>
            {state.history.map((entry, index) => {
              return (
                <li
                  key={`${index}-${entry.number}`}
                  className={entry.kind === "special" ? "chip special" : "chip"}
                  title={historyTitle(entry)}
                >
                  <span className="sr-only">
                    {entry.kind === "special" ? "Speciale" : "Normale"}
                  </span>
                  {entry.number}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {confirmReset && (
        <div className="overlay" onClick={() => setConfirmReset(false)}>
          <div
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="reset-title">Nuova partita</h2>
            <p>Il tabellone e la cronologia di questa partita verranno azzerati.</p>
            <div className="dialog-actions">
              <button
                type="button"
                ref={cancelRef}
                onClick={() => setConfirmReset(false)}
              >
                Annulla
              </button>
              <button type="button" className="draw" onClick={onReset}>
                Nuova partita
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function drawLabel(state: GameState): string {
  if (state.pending) return "In attesa della scelta";
  if (state.remaining.length === 0) return "Sacchetto vuoto";
  if (nextDrawIsSpecial(state)) return "Estrazione speciale";
  return "Estrai";
}

function progressLabel(state: GameState): string {
  if (state.pending) return "Scegli uno dei tre numeri";
  if (state.remaining.length === 0) return "Sacchetto vuoto";
  if (state.normalCount >= SPECIAL_EVERY && state.remaining.length < 3) {
    return "Meno di 3 numeri: si estrae in modo normale";
  }
  if (state.normalCount >= SPECIAL_EVERY) return "La prossima estrazione è speciale";
  const left = SPECIAL_EVERY - state.normalCount;
  return left === 1
    ? "Ancora 1 estrazione normale, poi la speciale"
    : `Ancora ${left} estrazioni normali, poi la speciale`;
}

function historyTitle(entry: GameState["history"][number]): string {
  if (entry.kind === "normal") return "Estrazione normale";
  const others = entry.offered.filter((number) => number !== entry.number);
  return `Estrazione speciale, scartati ${others.join(" e ")}`;
}

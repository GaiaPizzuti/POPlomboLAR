import { useEffect, useState } from "react";
import { NUMBERS, lastDraw, type GameState } from "./game";
import { PdfCanvas } from "./PdfCanvas";
import { loadGame, subscribeGame } from "./storage";
import { loadStage, subscribeStage } from "./stage";
import { usePdfDocument } from "./usePdfDocument";

export function PublicScreen() {
  const [game, setGame] = useState(loadGame);
  const [stage, setStage] = useState(loadStage);
  const pdf = usePdfDocument();

  useEffect(() => {
    document.title = "Tombola — schermo";
  }, []);

  useEffect(() => subscribeGame(() => setGame(loadGame())), []);
  useEffect(
    () =>
      subscribeStage(() => {
        setStage(loadStage());
      }),
    [],
  );

  const showingSlide =
    stage.view === "slide" &&
    stage.page !== null &&
    pdf !== null &&
    stage.page <= pdf.numPages;

  if (showingSlide && stage.page !== null && pdf) {
    return (
      <div className="public public-slide">
        <PdfCanvas pdf={pdf} pageNumber={stage.page} className="public-canvas" />
      </div>
    );
  }

  return <PublicBoard game={game} />;
}

function PublicBoard({ game }: { game: GameState }) {
  const last = lastDraw(game);
  const extracted = new Set(game.history.map((entry) => entry.number));

  return (
    <div className="public public-board">
      <header>
        <div className="brand">
          <p className="wordmark">Poplar</p>
          <h1>Tombola</h1>
        </div>
        <div className="stat">
          <strong>{game.remaining.length}</strong>
          <span>{game.pending ? "nel sacchetto, 3 in scelta" : "nel sacchetto"}</span>
        </div>
        <div className="stat">
          <strong>{game.history.length}</strong>
          <span>{game.history.length === 1 ? "estratto" : "estratti"}</span>
        </div>
      </header>

      <main>
        <section className="caller" aria-live="polite">
          {game.pending ? (
            <>
              <p className="eyebrow">Estrazione speciale</p>
              <h2>Tre numeri in gioco</h2>
              <p className="hint">Chi vince il gioco sceglie quale estrarre.</p>
              <div className="options">
                {game.pending.map((number) => (
                  <div key={number} className="ball ball-small">
                    {number}
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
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
                {last ? `Ultimo numero: ${last.number}` : "Nessun numero estratto"}
              </p>
            </>
          )}
        </section>

        <section className="board-panel" aria-labelledby="public-board-title">
          <div className="panel-head">
            <h2 id="public-board-title">Tabellone</h2>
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
      </main>
    </div>
  );
}

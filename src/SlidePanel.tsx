import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { PdfCanvas } from "./PdfCanvas";
import { openPdf } from "./pdf";
import { clearStoredPdf, saveStoredPdf } from "./pdfStore";
import {
  announcePdfChange,
  showBoard,
  showSlide,
  withPdf,
  type StageState,
} from "./stage";
import { usePdfDocument } from "./usePdfDocument";

type SlidePanelProps = {
  stage: StageState;
  onStage: (stage: StageState) => void;
};

export function SlidePanel({ stage, onStage }: SlidePanelProps) {
  const pdf = usePdfDocument();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewPage, setPreviewPage] = useState<number | null>(null);

  useEffect(() => {
    if (!pdf) {
      setPreviewPage(null);
      return;
    }
    setPreviewPage((current) =>
      current && current <= pdf.numPages ? current : 1,
    );
  }, [pdf]);

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setLoading(true);
    setError(null);
    try {
      const bytes = await file.arrayBuffer();
      const document = await openPdf(bytes);
      const pageCount = document.numPages;
      await document.cleanup();
      if (pageCount < 1) throw new Error("PDF vuoto");

      await saveStoredPdf({ name: file.name, bytes, pageCount, origin: "file" });
      const next = withPdf(file.name, pageCount);
      onStage(next);
      setPreviewPage(1);
      announcePdfChange();
    } catch {
      setError("Non riesco a leggere questo PDF.");
    } finally {
      setLoading(false);
    }
  }

  async function onClear() {
    await clearStoredPdf();
    onStage(withPdf(null, 0));
    setPreviewPage(null);
    announcePdfChange();
    setError(null);
  }

  function goLive() {
    if (!previewPage) return;
    onStage(showSlide(stage, previewPage));
  }

  const pages = pdf ? Array.from({ length: pdf.numPages }, (_, index) => index + 1) : [];
  const livePage = stage.view === "slide" ? stage.page : null;
  const previewIsLive = previewPage !== null && livePage === previewPage;
  const liveLabel = livePage ? `In onda: slide ${livePage}` : "In onda: tabellone";

  return (
    <section className="slide-panel" aria-labelledby="slide-title">
      <div className="slide-head">
        <div>
          <h2 id="slide-title">Giochi</h2>
          <p className="caption">
            {stage.pdfName
              ? `${stage.pdfName} · ${stage.pdfPages} ${
                  stage.pdfPages === 1 ? "pagina" : "pagine"
                }`
              : "Carica il PDF: ogni pagina è un gioco."}
          </p>
        </div>
        <p className={livePage ? "live-pill on" : "live-pill"}>{liveLabel}</p>
        <div className="slide-actions">
          <button type="button" onClick={() => inputRef.current?.click()} disabled={loading}>
            {stage.pdfName ? "Cambia PDF" : "Carica PDF"}
          </button>
          <button
            type="button"
            className="go-live"
            onClick={goLive}
            disabled={!previewPage || previewIsLive}
          >
            Manda in onda
          </button>
          <button
            type="button"
            onClick={() => onStage(showBoard(stage))}
            disabled={stage.view === "board"}
          >
            Mostra tabellone
          </button>
          {stage.pdfName && (
            <button type="button" onClick={() => void onClear()}>
              Togli PDF
            </button>
          )}
        </div>
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept="application/pdf"
          onChange={(event) => void onFile(event)}
        />
      </div>

      {error && <p className="slide-error">{error}</p>}

      {pdf && previewPage ? (
        <div className="slide-preview">
          <div className="slide-preview-head">
            <p className="caption">Anteprima: slide {previewPage}</p>
            {previewIsLive && <p className="caption">Già in onda</p>}
          </div>
          <PdfCanvas pdf={pdf} pageNumber={previewPage} className="slide-preview-canvas" />
        </div>
      ) : null}

      {pdf && pages.length > 0 ? (
        <ol className="slide-list">
          {pages.map((page) => {
            const preview = previewPage === page;
            const live = livePage === page;
            const className = [
              "slide-thumb",
              preview ? "preview" : "",
              live ? "live" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return (
              <li key={page}>
                <button
                  type="button"
                  className={className}
                  onClick={() => setPreviewPage(page)}
                  aria-pressed={preview}
                  aria-label={`Anteprima slide ${page}`}
                >
                  <PdfCanvas pdf={pdf} pageNumber={page} className="slide-canvas" lazy />
                  <span>{live ? `Slide ${page} · onda` : `Slide ${page}`}</span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="caption">Nessuna slide caricata.</p>
      )}
    </section>
  );
}

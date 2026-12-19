import { useEffect, useState } from "react";
import { openPdf, type PDFDocumentProxy } from "./pdf";
import { loadStoredPdf } from "./pdfStore";
import { subscribePdf } from "./stage";

export function usePdfDocument(): PDFDocumentProxy | null {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);

  useEffect(() => {
    let cancelled = false;
    let current: PDFDocumentProxy | null = null;

    async function reload() {
      const stored = await loadStoredPdf();
      if (cancelled) return;

      if (!stored) {
        current = null;
        setPdf(null);
        return;
      }

      try {
        const next = await openPdf(stored.bytes);
        if (cancelled) {
          void next.cleanup();
          return;
        }
        current = next;
        setPdf(next);
      } catch {
        if (!cancelled) {
          current = null;
          setPdf(null);
        }
      }
    }

    void reload();
    const unsubscribe = subscribePdf(() => {
      void reload();
    });

    return () => {
      cancelled = true;
      unsubscribe();
      void current?.cleanup();
    };
  }, []);

  return pdf;
}

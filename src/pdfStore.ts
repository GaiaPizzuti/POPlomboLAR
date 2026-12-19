import { FILES_STORE, openDb, requestToPromise } from "./idb";

const PDF_KEY = "games-pdf";

export type PdfOrigin = "bundled" | "file";

export type StoredPdf = {
  name: string;
  bytes: ArrayBuffer;
  pageCount: number;
  origin?: PdfOrigin;
  version?: number;
};

export const BUNDLED_PDF = {
  url: "/Poplar_Quiz.pdf",
  name: "Poplar_Quiz.pdf",
  version: 1,
} as const;

const CLEARED_KEY = "poplombolar-pdf-cleared";

export async function loadStoredPdf(): Promise<StoredPdf | null> {
  const db = await openDb();
  if (!db) return null;

  try {
    const record = await requestToPromise<StoredPdf | undefined>(
      db.transaction(FILES_STORE, "readonly").objectStore(FILES_STORE).get(PDF_KEY),
    );
    if (!record || !(record.bytes instanceof ArrayBuffer) || !record.name) {
      return null;
    }
    return record;
  } catch {
    return null;
  } finally {
    db.close();
  }
}

export async function saveStoredPdf(pdf: StoredPdf): Promise<void> {
  const db = await openDb();
  if (!db) throw new Error("Archivio PDF non disponibile");

  try {
    await requestToPromise(
      db.transaction(FILES_STORE, "readwrite").objectStore(FILES_STORE).put(pdf, PDF_KEY),
    );
  } finally {
    db.close();
  }
}

export async function clearStoredPdf(): Promise<void> {
  const db = await openDb();
  if (db) {
    try {
      await requestToPromise(
        db.transaction(FILES_STORE, "readwrite").objectStore(FILES_STORE).delete(PDF_KEY),
      );
    } finally {
      db.close();
    }
  }
  markPdfCleared(true);
}

export async function ensureBundledPdf(): Promise<StoredPdf | null> {
  const existing = await loadStoredPdf();
  if (existing?.origin === "file") return existing;
  if (
    existing?.origin === "bundled" &&
    existing.version === BUNDLED_PDF.version &&
    existing.pageCount > 0
  ) {
    return existing;
  }
  if (!existing && wasPdfCleared()) return null;

  try {
    const response = await fetch(BUNDLED_PDF.url);
    if (!response.ok) return existing;
    const bytes = await response.arrayBuffer();
    if (!isPdfBytes(bytes)) return existing;

    const { openPdf } = await import("./pdf");
    const document = await openPdf(bytes);
    const pageCount = document.numPages;
    await document.cleanup();
    if (pageCount < 1) return existing;

    const stored: StoredPdf = {
      name: BUNDLED_PDF.name,
      bytes,
      pageCount,
      origin: "bundled",
      version: BUNDLED_PDF.version,
    };
    await saveStoredPdf(stored);
    markPdfCleared(false);
    return stored;
  } catch {
    return existing;
  }
}

function isPdfBytes(bytes: ArrayBuffer): boolean {
  if (bytes.byteLength < 5) return false;
  const header = new Uint8Array(bytes, 0, 4);
  return header[0] === 0x25 && header[1] === 0x50 && header[2] === 0x44 && header[3] === 0x46;
}

function wasPdfCleared(): boolean {
  try {
    return window.localStorage.getItem(CLEARED_KEY) === "1";
  } catch {
    return false;
  }
}

function markPdfCleared(cleared: boolean): void {
  try {
    if (cleared) window.localStorage.setItem(CLEARED_KEY, "1");
    else window.localStorage.removeItem(CLEARED_KEY);
  } catch {
    // Ignore storage failures; the PDF can still be loaded from disk.
  }
}


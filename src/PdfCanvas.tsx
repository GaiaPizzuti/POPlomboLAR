import { useEffect, useRef } from "react";
import { renderPdfPage, type PDFDocumentProxy, type RenderTask } from "./pdf";

type PdfCanvasProps = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  className?: string;
  lazy?: boolean;
};

export function PdfCanvas({ pdf, pageNumber, className, lazy = false }: PdfCanvasProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;

    let cancelled = false;
    let drawing = false;
    let queued = false;
    let task: RenderTask | null = null;

    async function draw() {
      const currentWrap = wrapRef.current;
      const currentCanvas = canvasRef.current;
      if (!currentWrap || !currentCanvas || cancelled) return;
      if (currentWrap.clientWidth < 2 || currentWrap.clientHeight < 2) return;
      if (drawing) {
        queued = true;
        return;
      }

      drawing = true;
      try {
        task?.cancel();
        const next = await renderPdfPage(
          pdf,
          pageNumber,
          currentCanvas,
          currentWrap.clientWidth,
          currentWrap.clientHeight,
        );
        if (cancelled) {
          next.cancel();
          return;
        }
        task = next;
        await next.promise;
      } catch {
        if (!cancelled) {
          const context = currentCanvas.getContext("2d");
          context?.clearRect(0, 0, currentCanvas.width, currentCanvas.height);
        }
      } finally {
        drawing = false;
        if (queued && !cancelled) {
          queued = false;
          void draw();
        }
      }
    }

    const observer = new ResizeObserver(() => {
      if (!cancelled) void draw();
    });
    observer.observe(wrap);

    let visibility: IntersectionObserver | null = null;
    if (lazy) {
      visibility = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !cancelled) void draw();
      });
      visibility.observe(wrap);
    } else {
      void draw();
    }

    return () => {
      cancelled = true;
      task?.cancel();
      observer.disconnect();
      visibility?.disconnect();
    };
  }, [pdf, pageNumber, lazy]);

  return (
    <div ref={wrapRef} className={className}>
      <canvas ref={canvasRef} />
    </div>
  );
}

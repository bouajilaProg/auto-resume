import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import { EventBus, PDFLinkService, PDFViewer } from "pdfjs-dist/legacy/web/pdf_viewer.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import "pdfjs-dist/legacy/web/pdf_viewer.css";

GlobalWorkerOptions.workerSrc = workerUrl;

async function load(blob: Blob) {
  return getDocument({ data: await blob.arrayBuffer(), useWasm: false });
}

export async function thumbnail(blob: Blob) {
  const task = await load(blob);
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 420 / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, viewport }).promise;
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(value =>
      value ? resolve(value) : reject(new Error("Thumbnail unavailable.")), "image/webp", 0.85));
  } finally { await task.destroy(); }
}

export async function openPdf(blob: Blob, outer: HTMLDivElement, inner: HTMLDivElement, active: () => boolean, position = { left: 0, top: 0 }, initialScale = "page-width", removePageBorders = false) {
  const task = await load(blob);
  try {
    const pdf = await task.promise;
    if (!active()) { await task.destroy(); return; }
    const eventBus = new EventBus();
    const links = new PDFLinkService({ eventBus, externalLinkTarget: 2, externalLinkRel: "noopener noreferrer" });
    const viewer = new PDFViewer({ container: outer, viewer: inner, eventBus, linkService: links,
      annotationMode: 1, removePageBorders });
    links.setViewer(viewer);
    const resize = new ResizeObserver(() => {
      if (active() && viewer.currentScaleValue === "page-width") {
        viewer.currentScaleValue = "page-width";
      }
    });
    const fit = () => {
      viewer.currentScaleValue = initialScale;
      requestAnimationFrame(() => { if (active()) outer.scrollTo(position); });
    };
    eventBus.on("pagesinit", fit);
    links.setDocument(pdf);
    viewer.setDocument(pdf);
    resize.observe(outer);
    return {
      dispose() {
        resize.disconnect();
        eventBus.off("pagesinit", fit);
        inner.replaceChildren();
        void task.destroy();
      },
      scale(value: string) { viewer.currentScaleValue = value; },
      zoom(direction: number) {
        viewer.updateScale({ steps: direction });
        return String(viewer.currentScale);
      },
    };
  } catch (error) { await task.destroy(); throw error; }
}

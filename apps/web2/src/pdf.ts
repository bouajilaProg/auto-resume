import { ResumeSchema, type Resume } from "bouajila-resume-generator/types";

let worker: Worker | undefined;
let nextId = 0;
const pending = new Map<number, { resolve: (blob: Blob) => void; reject: (error: Error) => void }>();

function getWorker() {
  if (worker) return worker;
  const active = new Worker(new URL("./compiler.worker.ts", import.meta.url), { type: "module" });
  active.onmessage = ({ data }: MessageEvent<{ id: number; blob?: Blob; error?: string }>) => {
    const job = pending.get(data.id);
    pending.delete(data.id);
    if (data.blob) job?.resolve(data.blob);
    else job?.reject(new Error(data.error));
  };
  active.onerror = () => {
    active.terminate();
    worker = undefined;
    for (const job of pending.values()) job.reject(new Error("The PDF renderer could not start. Try again."));
    pending.clear();
  };
  worker = active;
  return active;
}

export function compilePdf(resume: Resume) {
  const result = ResumeSchema.safeParse(resume);
  if (!result.success) {
    const error = result.error.issues.map(issue => issue.message).join(" ");
    return Promise.reject(new Error(error));
  }
  return new Promise<Blob>((resolve, reject) => {
    const active = getWorker();
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    active.postMessage({ id, resume: result.data });
  });
}

export function downloadPdf(blob: Blob, title: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[\\/:*?"<>|]/g, "_") || "resume"}.pdf`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

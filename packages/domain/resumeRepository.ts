import type { Resume, ResumeConfig } from "./types/resumeTypes/index.js";

export interface ResumeDocument {
  id: string;
  title: string;
  content: Resume;
  configs: ResumeConfig[];
  activeConfigId?: string | null;
  orderIndex: number;
  revision: number;
}
export interface PendingWrite {
  kind: "create" | "update" | "delete";
  document: ResumeDocument;
  token: string;
  conflict?: boolean;
}
export type SyncState = "synced" | "saving" | "offline" | "conflict" | "error";
export interface RepositoryState {
  documents: Record<string, ResumeDocument>;
  pending: Record<string, PendingWrite>;
  activeId: string | null;
}
export const storageScope = (userId: string | null) => `auto-resume:v2:${userId ? `account:${userId}` : "guest"}:`;
export const emptyRepository = (): RepositoryState => ({ documents: {}, pending: {}, activeId: null });
export function readRepository(storage: Pick<Storage, "getItem">, userId: string | null): RepositoryState {
  try {
    const value = JSON.parse(storage.getItem(`${storageScope(userId)}repository`) || "null");
    if (value && value.documents && value.pending) return value;
  } catch { /* Keep malformed data in storage for manual recovery. */ }
  return emptyRepository();
}

// Serializes writes, retains edits made during an in-flight request, and never
// drops another resume when the debounce timer is replaced.
export class ResumeRepository {
  state: RepositoryState;
  private timer?: ReturnType<typeof setTimeout>;
  private controller = new AbortController();
  private flushing = false;
  private stopped = false;
  constructor(
    readonly userId: string | null,
    private storage: Pick<Storage, "getItem" | "setItem">,
    private onChange: (state: RepositoryState, status: SyncState) => void,
    private request: typeof fetch = (input, init) => fetch(input, init),
  ) { this.state = readRepository(storage, userId); }

  publish(status: SyncState) {
    this.storage.setItem(`${storageScope(this.userId)}repository`, JSON.stringify(this.state));
    this.onChange(this.state, status);
  }
  requestForAccount(url: string, init: RequestInit = {}) {
    return this.request(url, { ...init, signal: this.controller.signal, headers: {
      "Content-Type": "application/json", "x-account-id": this.userId || "", ...init.headers,
    } });
  }
  async load() {
    if (!this.userId) { this.publish("offline"); return; }
    try {
      const response = await this.requestForAccount("/api/resumes");
      if (!response.ok) throw new Error("Unable to load account resumes.");
      const { resumes } = await response.json() as { resumes: ResumeDocument[] };
      if (this.stopped) return;
      const documents = Object.fromEntries(resumes.map(item => [item.id, item]));
      for (const [id, write] of Object.entries(this.state.pending)) {
        // Keep the original base revision, including across reloads.
        if (write.kind === "delete") delete documents[id];
        else documents[id] = write.document;
      }
      this.state = { ...this.state, documents };
      this.publish(this.status());
      await this.flush();
    } catch {
      if (!this.stopped) this.publish("offline");
    }
  }
  status(): SyncState {
    const pending = Object.values(this.state.pending);
    return pending.some(item => item.conflict) ? "conflict" : pending.length ? "saving" : "synced";
  }
  setActive(id: string | null) {
    this.state = { ...this.state, activeId: id };
    this.publish(this.userId ? this.status() : "offline");
  }
  put(document: ResumeDocument, kind?: "create" | "update") {
    const previous = this.state.pending[document.id];
    const pending = { ...this.state.pending };
    if (this.userId) pending[document.id] = {
      kind: previous?.kind === "create" ? "create" : kind || "update",
      document: { ...document, revision: previous?.document.revision ?? document.revision },
      token: crypto.randomUUID(), conflict: previous?.conflict,
    };
    this.state = { ...this.state, documents: { ...this.state.documents, [document.id]: document }, pending };
    this.publish(this.userId ? this.status() : "offline");
    this.schedule();
  }
  remove(id: string) {
    const documents = { ...this.state.documents };
    const document = documents[id];
    if (!document) return;
    delete documents[id];
    const pending = { ...this.state.pending };
    if (this.userId) pending[id] = { kind: "delete", document, token: crypto.randomUUID() };
    this.state = { ...this.state, documents, pending };
    this.publish(this.userId ? this.status() : "offline");
    this.schedule();
  }
  schedule(delay = 600) {
    if (!this.userId || this.stopped) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), delay);
  }
  async flush() {
    if (!this.userId || this.flushing || this.stopped) return;
    this.flushing = true;
    let retry = false;
    let failed = false;
    try {
      for (const id of Object.keys(this.state.pending)) {
        const write = this.state.pending[id];
        if (!write || write.conflict) continue;
        try {
          const response = await this.requestForAccount(write.kind === "create" ? "/api/resumes" : `/api/resumes/${id}`, {
            method: write.kind === "delete" ? "DELETE" : write.kind === "create" ? "POST" : "PUT",
            body: write.kind === "delete" ? undefined : JSON.stringify(write.document),
          });
          if (this.stopped) return;
          if (response.status === 409) {
            this.state = { ...this.state, pending: { ...this.state.pending, [id]: { ...this.state.pending[id], conflict: true } } };
            continue;
          }
          if (!(response.ok || (write.kind === "delete" && response.status === 404))) {
            failed = true;
            retry = response.status >= 500 || response.status === 429 || retry;
            continue;
          }
          const saved = write.kind === "delete" ? null : (await response.json()).resume as ResumeDocument;
          const pending = { ...this.state.pending };
          const documents = { ...this.state.documents };
          const sameDocument = saved && JSON.stringify([saved.title, saved.content, saved.configs, saved.activeConfigId || null, saved.orderIndex]) === JSON.stringify([write.document.title, write.document.content, write.document.configs, write.document.activeConfigId || null, write.document.orderIndex]);
          if (write.kind === "create" && saved && !sameDocument && pending[id]?.token === write.token) {
            // A previous create may have committed before its response was lost.
            // Treat the existing row as a base revision, not an acknowledgement
            // of newer edits which have never reached the server.
            pending[id] = { ...pending[id], kind: "update", document: { ...pending[id].document, revision: saved.revision } };
            documents[id] = pending[id].document;
          } else if (pending[id]?.token === write.token) {
            delete pending[id];
            if (saved && documents[id]) documents[id] = saved;
          } else if (pending[id] && saved) {
            pending[id] = { ...pending[id], kind: pending[id].kind === "delete" ? "delete" : "update", document: { ...pending[id].document, revision: saved.revision } };
            if (documents[id]) documents[id] = { ...documents[id], revision: saved.revision };
          }
          this.state = { ...this.state, documents, pending };
        } catch {
          if (this.stopped) return;
          failed = true;
          retry = true;
          break;
        }
      }
      this.publish(this.status() === "conflict" ? "conflict" : failed ? (retry ? "offline" : "error") : this.status());
    } finally {
      this.flushing = false;
      if (retry) this.schedule(10_000);
      else if (!failed && Object.values(this.state.pending).some(write => !write.conflict)) this.schedule();
    }
  }
  // Explicit recovery keeps the locally edited copy and reloads the server copy.
  async preserveConflicts() {
    for (const [id, write] of Object.entries(this.state.pending)) {
      if (!write.conflict) continue;
      const pending = { ...this.state.pending };
      delete pending[id];
      this.state = { ...this.state, pending };
      if (write.kind !== "delete") {
        const title = `${write.document.title} (recovered copy)`;
        const copy = { ...write.document, id: crypto.randomUUID(), title, content: { ...write.document.content, name: title }, revision: 1 };
        this.put(copy, "create");
      }
    }
    this.publish(this.status());
    await this.load();
  }
  dispose() {
    this.stopped = true;
    clearTimeout(this.timer);
    this.controller.abort();
  }
}

import { openDB } from "idb";
import type { DBSchema } from "idb";
import { ResumeRepository, storageScope, type RepositoryState, type SyncState } from "@autoresume/domain/resumeRepository";

export interface Account { id: string; name: string; expiresAt: string }
export interface Preferences { inlineEditing: boolean }
interface WorkspaceDB extends DBSchema {
  state: { key: string; value: string };
  assets: { key: string; value: { key: string; blob: Blob } };
  offline: { key: string; value: string };
}
let database: ReturnType<typeof openDB<WorkspaceDB>> | undefined;
export const db = () => database ??= openDB<WorkspaceDB>("autoresume", 1, {
  upgrade(store) {
    store.createObjectStore("state");
    store.createObjectStore("assets");
    store.createObjectStore("offline");
  },
});
const read = async (key: string) => (await db()).get("state", key);
const write = async (key: string, value: string) => (await db()).put("state", value, key);
export async function getAccount(): Promise<Account | null> {
  const saved = await read("last-account");
  const account = saved ? JSON.parse(saved) as Account : null;
  return account && Date.parse(account.expiresAt) > Date.now() ? account : null;
}
export const rememberAccount = (account: Account | null) => write("last-account", JSON.stringify(account));
export async function getMode() { return await read("mode"); }
export const setMode = (mode: string) => write("mode", mode);
const recentResumeLimit = 8;

export function recentResumeIds(scope: string): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(scope + "recent-resumes") ?? "[]");
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string").slice(0, recentResumeLimit) : [];
  } catch { return []; }
}

export function rememberRecentResume(scope: string, id: string) {
  const recent = recentResumeIds(scope);
  if (recent[0] === id) return;
  const updated = [id, ...recent.filter(existing => existing !== id)].slice(0, recentResumeLimit);
  try { localStorage.setItem(scope + "recent-resumes", JSON.stringify(updated)); } catch { /* Storage may be disabled. */ }
}

const prefsKey = (id: string | null) => storageScope(id) + "features";
export async function getPreferences(id: string | null): Promise<Preferences> {
  const value = await read(prefsKey(id));
  return { inlineEditing: true, ...(value ? JSON.parse(value) : {}) };
}
export const savePreferences = (id: string | null, prefs: Preferences) => write(prefsKey(id), JSON.stringify(prefs));

export async function connectRepository(id: string | null, notify: (state: RepositoryState, status: SyncState) => void) {
  const database = await db();
  const key = storageScope(id) + "repository";
  let current = await database.get("state", key) ?? null;
  let writes = Promise.resolve();
  let failure: unknown;
  const repo = new ResumeRepository(id, {
    getItem: () => current,
    setItem: (_key, value) => {
      current = value;
      writes = writes.then(async () => { await database.put("state", value, key); failure = undefined; })
        .catch(error => { failure = error; notify(repo.state, "error"); });
    },
  }, notify);
  return {
    repo,
    async saved() { await writes; if (failure) throw failure; },
    async removeSnapshots() {
      await writes;
      const pending = repo.state.pending;
      const docs = Object.fromEntries(Object.entries(pending)
        .filter(([, operation]) => operation.kind !== "delete").map(([key, operation]) => [key, operation.document]));
      await database.put("state", JSON.stringify({ documents: docs, pending, activeId: null }), key);
      const transaction = database.transaction(["assets", "offline"], "readwrite");
      for (const store of [transaction.objectStore("assets"), transaction.objectStore("offline")]) {
        const keys = (await store.getAllKeys()).filter(key => key.startsWith(storageScope(id)));
        await Promise.all(keys.map(key => store.delete(key)));
      }
      await transaction.done;
    },
  };
}

export async function readAsset(scope: string, id: string, type: string, signature: string) {
  const asset = await (await db()).get("assets", scope + id + ":" + type);
  return asset?.key === signature ? asset.blob : undefined;
}
export async function saveAsset(scope: string, id: string, type: string, key: string, blob: Blob) {
  await (await db()).put("assets", { key, blob }, scope + id + ":" + type);
}
export async function removeAssets(scope: string, id: string) {
  const transaction = (await db()).transaction(["assets", "offline"], "readwrite");
  await Promise.all(["pdf", "thumbnail"].map(type => transaction.objectStore("assets").delete(scope + id + ":" + type)));
  await transaction.objectStore("offline").delete(scope + id);
  await transaction.done;
}
export async function pinned(scope: string, id: string) {
  return (await db()).get("offline", scope + id);
}
export async function pin(scope: string, id: string, signature: string, blob: Blob) {
  const transaction = (await db()).transaction(["assets", "offline"], "readwrite");
  await transaction.objectStore("assets").put({ key: signature, blob }, scope + id + ":pdf");
  await transaction.objectStore("offline").put(signature, scope + id);
  await transaction.done;
}

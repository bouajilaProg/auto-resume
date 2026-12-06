import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_, item) => item && typeof item === "object" && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
}
export function contentHash(value: unknown): string {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

// Owner-scoped cache directories prevent reuse across account boundaries.
// Concurrent identical requests share one compilation; failures are never cached.
export class CompileCache {
  private pending = new Map<string, Promise<Uint8Array>>();
  constructor(private directory: string, private fingerprint: string) {}
  async get(owner: string, resume: unknown, compile: () => Promise<Uint8Array>) {
    const hash = contentHash({ resume, fingerprint: this.fingerprint });
    const scope = contentHash(owner);
    const directory = path.join(this.directory, scope);
    const file = path.join(directory, `${hash}.pdf`);
    try {
      const buffer = await fs.readFile(file);
      if (buffer.subarray(0, 5).toString() === "%PDF-") return { hash, buffer, cached: true };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const key = `${scope}:${hash}`;
    const existing = this.pending.get(key);
    if (existing) return { hash, buffer: await existing, cached: true };
    const work = (async () => {
      const buffer = await compile();
      await fs.mkdir(directory, { recursive: true, mode: 0o700 });
      const temporary = `${file}.${randomUUID()}.tmp`;
      try {
        await fs.writeFile(temporary, buffer, { flag: "wx", mode: 0o600 });
        await fs.rename(temporary, file);
      } finally { await fs.rm(temporary, { force: true }); }
      return buffer;
    })();
    this.pending.set(key, work);
    try { return { hash, buffer: await work, cached: false }; }
    finally { this.pending.delete(key); }
  }
}

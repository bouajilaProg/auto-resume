import { Effect } from "effect";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { promises as fs } from "node:fs";
import path from "node:path";
import { dataPath } from "./paths";
import { randomUUID } from "node:crypto";
import { sqlite } from "@/db";
import { generatorRoot } from "./generator-fingerprint";

const exec = promisify(execFile);
const check = (name: string, run: () => Promise<unknown>) => Effect.tryPromise(run).pipe(
  Effect.timeout("5 seconds"),
  Effect.match({ onSuccess: () => ({ name, status: "ok" as const }), onFailure: () => ({ name, status: "error" as const }) }),
);
export const health = Effect.gen(function* () {
  const checks = yield* Effect.all([
    check("database", async () => { sqlite.prepare("SELECT 1 FROM resume LIMIT 1").get(); }),
    check("typst", () => exec("typst", ["--version"], { timeout: 4000 })),
    check("generator", () => fs.access(path.join(generatorRoot, "template/standard/lib.typ"))),
    check("storage", async () => {
      const directory = dataPath(process.env.PDF_STORAGE_PATH, "data/resumes");
      await fs.mkdir(directory, { recursive: true });
      const file = path.join(directory, `.health-${randomUUID()}`);
      try { await fs.writeFile(file, "ok", { flag: "wx" }); }
      finally { await fs.rm(file, { force: true }); }
    }),
  ], { concurrency: "unbounded" });
  checks.unshift({ name: "backend", status: "ok" });
  return { status: checks.every(check => check.status === "ok") ? "ok" : "degraded", checks };
});

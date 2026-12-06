import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const require = createRequire(import.meta.url);
const exec = promisify(execFile);
export const generatorRoot = path.dirname(require.resolve("bouajila-resume-generator/package.json"));
export async function generatorFingerprint() {
  const hash = createHash("sha256");
  async function collect(directory: string) {
    for (const item of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const file = path.join(directory, item.name);
      if (item.isDirectory()) await collect(file);
      else hash.update(path.relative(generatorRoot, file)).update(await readFile(file));
    }
  }
  await collect(path.join(generatorRoot, "template"));
  await collect(path.join(generatorRoot, "dist"));
  // Font availability affects layout. Include the actual installed font inventory.
  const [typst, fonts] = await Promise.all([exec("typst", ["--version"], { timeout: 5000 }), exec("typst", ["fonts", "--variants"], { timeout: 5000 })]);
  hash.update(typst.stdout).update(fonts.stdout);
  return hash.digest("hex");
}

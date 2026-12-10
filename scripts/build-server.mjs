import { build } from "esbuild";
import { cp } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const root = fileURLToPath(new URL("..", import.meta.url));
await build({
  absWorkingDir: root,
  entryPoints: {
    server: "apps/api/src/main.ts",
    migrate: "apps/api/db/migrate.ts",
    seed: "apps/api/db/seed.ts",
    reconcile: "scripts/reconcile.ts",
  },
  outdir: "apps/api/dist",
  outExtension: { ".js": ".mjs" },
  bundle: true, platform: "node", packages: "external", format: "esm", target: "node22",
  tsconfig: "apps/api/tsconfig.json",
});
// The seed bundle resolves sample resumes relative to its own directory.
await cp(join(root, "apps/api/db/examples"), join(root, "apps/api/dist/examples"), { recursive: true });

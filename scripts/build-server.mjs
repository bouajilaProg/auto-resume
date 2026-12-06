import { build } from "esbuild";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("..", import.meta.url));
await build({
  absWorkingDir: root,
  entryPoints: ["apps/api/src/main.ts"],
  outfile: "apps/api/dist/server.mjs",
  bundle: true, platform: "node", packages: "external", format: "esm", target: "node22",
  tsconfig: "apps/api/tsconfig.json",
});

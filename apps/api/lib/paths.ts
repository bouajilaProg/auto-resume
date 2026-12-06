import { fileURLToPath } from "node:url";
import path from "node:path";

// Both source modules and the bundled server are one level below apps/api.
export const workspaceRoot = fileURLToPath(new URL("../../../", import.meta.url));
export const dataPath = (value: string | undefined, fallback: string) => path.resolve(workspaceRoot, value || fallback);

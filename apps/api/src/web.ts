import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { dataPath } from "../lib/paths";

const root = dataPath(process.env.WEB_DIST_PATH, "apps/web2/dist");
const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml",
  ".wasm": "application/wasm", ".png": "image/png", ".ttf": "font/ttf", ".woff2": "font/woff2",
};

export async function serveWeb(pathname: string, method: string) {
  if ((method !== "GET" && method !== "HEAD") || process.env.AUTORESUME_API_ONLY === "1") return;
  const entry = pathname === "/" || pathname === "/index.html" || /^\/resumes(?:\/[a-zA-Z0-9_-]+(?:\/edit)?)?\/?$/.test(pathname);
  let decoded: string;
  try { decoded = decodeURIComponent(pathname); } catch { return; }
  const path = resolve(root, entry ? "index.html" : "." + decoded);
  const extension = extname(path);
  if (!path.startsWith(root + sep) || !Object.hasOwn(contentTypes, extension) || (!entry && extension === ".html")) return;
  try {
    const bytes = await readFile(path);
    return new Response(method === "HEAD" ? null : new Uint8Array(bytes), {
      headers: { "Content-Type": contentTypes[extension], "X-Content-Type-Options": "nosniff",
        "Cache-Control": pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache" },
    });
  } catch (error) {
    if (["ENOENT", "EISDIR", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code || "")) return;
    throw error;
  }
}

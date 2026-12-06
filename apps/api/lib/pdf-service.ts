import { dataPath } from "./paths";
import fs from "node:fs";
import path from "node:path";
import { randomUUID, createHash } from "node:crypto";
import { db } from "@/db";
import { generatedPdf, resume } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { RequestError, validateActiveConfig } from "./resume-validation";

const STORAGE_DIR = dataPath(process.env.PDF_STORAGE_PATH, "data/resumes");
export function ownedResume(userId: string, resumeId: string, configId = "default") {
  const record = db.select().from(resume).where(and(eq(resume.id, resumeId), eq(resume.userId, userId))).get();
  if (!record) throw new RequestError("Resume not found.", 404);
  const configs = JSON.parse(record.configs) as { id: string }[];
  validateActiveConfig(configs, configId);
  return record;
}
function resolveFile(relativePath: string) {
  const absolute = path.resolve(STORAGE_DIR, relativePath);
  if (!absolute.startsWith(path.resolve(STORAGE_DIR) + path.sep)) throw new Error("Invalid PDF storage path.");
  return absolute;
}
function removeFile(relativePath: string) {
  if (db.select({ id: generatedPdf.id }).from(generatedPdf).where(eq(generatedPdf.filePath, relativePath)).get()) return;
  try { fs.unlinkSync(resolveFile(relativePath)); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.error("PDF cleanup failed:", error);
  }
}
export interface SavePdfParams {
  userId: string;
  resumeId: string;
  configId?: string | null;
  buffer: Buffer | Uint8Array;
  fileName?: string;
  revision?: number;
}
export async function saveGeneratedPdf({ userId, resumeId, configId: inputConfig, buffer, fileName = "resume.pdf", revision }: SavePdfParams) {
  const configId = inputConfig || "default";
  // Validate before writing any bytes, including callers outside the compile route.
  const source = ownedResume(userId, resumeId, configId);
  if (revision !== undefined && source.revision !== revision) throw new RequestError("Resume changed while generating PDF. Please retry.", 409);
  const directory = path.join(STORAGE_DIR, userId);
  fs.mkdirSync(directory, { recursive: true });
  const id = randomUUID();
  const hash = createHash("sha256").update(buffer).digest("hex");
  const relativePath = `${userId}/${hash}.pdf`;
  const absolute = resolveFile(relativePath);
  const temporary = `${absolute}.${id}.tmp`;
  let previous: string | undefined;
  try {
    // Immutable files mean the previous download remains valid until the database
    // points at a completely written replacement. Concurrent requests are serialized
    // by SQLite's transaction and unique owner/resume/configuration key.
    if (!fs.existsSync(absolute)) {
      fs.writeFileSync(temporary, buffer, { flag: "wx", mode: 0o600 });
      fs.renameSync(temporary, absolute);
    }
    const record = db.transaction(tx => {
      const current = ownedResume(userId, resumeId, configId);
      if (current.revision !== source.revision) throw new RequestError("Resume changed while generating PDF. Please retry.", 409);
      const existing = tx.select().from(generatedPdf).where(and(eq(generatedPdf.userId, userId), eq(generatedPdf.resumeId, resumeId), eq(generatedPdf.configId, configId))).get();
      previous = existing?.filePath;
      const values = { id: existing?.id || id, userId, resumeId, configId, filePath: relativePath, fileName: fileName.replace(/[\\/:*?"<>|\r\n]/g, "_").slice(0, 200), fileSize: buffer.byteLength, sourceRevision: source.revision, createdAt: new Date() };
      tx.insert(generatedPdf).values(values).onConflictDoUpdate({ target: [generatedPdf.userId, generatedPdf.resumeId, generatedPdf.configId], set: values }).run();
      return values;
    });
    if (previous && previous !== relativePath) removeFile(previous);
    return record;
  } catch (error) {
    removeFile(relativePath);
    try { fs.unlinkSync(temporary); } catch { /* No temporary file remains. */ }
    throw error;
  }
}
export async function getLatestPdf(resumeId: string, configId: string | undefined, userId: string) {
  ownedResume(userId, resumeId, configId || "default");
  const record = db.select().from(generatedPdf).where(and(eq(generatedPdf.userId, userId), eq(generatedPdf.resumeId, resumeId), eq(generatedPdf.configId, configId || "default"))).get();
  if (!record) return null;
  const absolutePath = resolveFile(record.filePath);
  try {
    // Read before yielding so a concurrent replacement cannot unlink the file
    // between looking up its metadata and opening it for download.
    return { ...record, absolutePath, buffer: fs.readFileSync(absolutePath) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
export async function deletePdf(id: string, userId: string) {
  const record = db.select().from(generatedPdf).where(and(eq(generatedPdf.id, id), eq(generatedPdf.userId, userId))).get();
  if (!record) return false;
  db.delete(generatedPdf).where(eq(generatedPdf.id, id)).run();
  removeFile(record.filePath);
  return true;
}
// Run while the application is stopped, after migrations. Removes files left by
// interrupted writes/deletions and old duplicate records, without touching live PDFs.
export function reconcilePdfFiles() {
  if (!fs.existsSync(STORAGE_DIR)) return;
  const referenced = new Set(db.select({ filePath: generatedPdf.filePath }).from(generatedPdf).all().map(item => path.resolve(STORAGE_DIR, item.filePath)));
  for (const directory of fs.readdirSync(STORAGE_DIR, { withFileTypes: true })) {
    if (!directory.isDirectory()) continue;
    for (const file of fs.readdirSync(path.join(STORAGE_DIR, directory.name), { withFileTypes: true })) {
      if (!file.isFile()) continue;
      const relative = `${directory.name}/${file.name}`;
      if (!referenced.has(resolveFile(relative))) removeFile(relative);
    }
  }
}

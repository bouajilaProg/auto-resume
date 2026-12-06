import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { initializeDatabase } from "../apps/api/db/initialize";
import { ResumeRepository, readRepository } from "../packages/domain/resumeRepository";
import type { ResumeDocument } from "../packages/domain/resumeRepository";
import { DEFAULT_RESUME } from "../packages/domain/types/resumeTypes/defaults";
import { DEFAULT_CONFIG } from "../packages/domain/types/resumeTypes/config";
import { parseInput, ResumeWriteSchema, ResumeUpdateSchema, readJson } from "../apps/api/lib/resume-validation";

const migrations = path.resolve("drizzle");
const initialSQL = fs.readFileSync(path.join(migrations, "0000_heavy_valeria_richards.sql"), "utf8");
const document = (id = "resume-a"): ResumeDocument => ({ id, title: "Draft", content: structuredClone(DEFAULT_RESUME), configs: [DEFAULT_CONFIG], orderIndex: 0, revision: 1 });
function memoryStorage() {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) || null, setItem: (key: string, value: string) => { values.set(key, value); } };
}
function repository(request: typeof fetch) {
  const store = new ResumeRepository("alice", memoryStorage(), () => {}, request);
  store.state.documents = { "resume-a": document() };
  return store;
}

test("fresh migrations are repeatable and legacy data is preserved", () => {
  for (const legacy of [false, true]) {
    const sqlite = new Database(":memory:");
    try {
      if (legacy) {
        sqlite.exec(initialSQL);
        sqlite.prepare("INSERT INTO user (id, name, email, email_verified, created_at, updated_at) VALUES ('alice', 'Alice', 'alice@internal.local', 0, 1, 1)").run();
      }
      initializeDatabase(sqlite, migrations);
      initializeDatabase(sqlite, migrations);
      assert.equal((sqlite.prepare("SELECT count(*) AS n FROM __drizzle_migrations").get() as { n: number }).n, 2);
      assert.ok(sqlite.prepare("SELECT name FROM sqlite_master WHERE name = 'resume_import'").get());
      if (legacy) assert.ok(sqlite.prepare("SELECT id FROM user WHERE id = 'alice'").get());
    } finally { sqlite.close(); }
  }
});
test("legacy baseline refuses an unknown schema", () => {
  const sqlite = new Database(":memory:");
  sqlite.exec("CREATE TABLE user (id text)");
  assert.throws(() => initializeDatabase(sqlite, migrations), /differs from the legacy baseline/);
  sqlite.close();
});
test("draft validation permits empty text but rejects malformed structures and JSON", async () => {
  assert.ok(parseInput(ResumeWriteSchema, document()));
  assert.throws(() => parseInput(ResumeWriteSchema, { ...document(), content: "{invalid" }));
  assert.throws(() => parseInput(ResumeWriteSchema, { ...document(), content: { ...DEFAULT_RESUME, sections: [{ type: "unknown", body: [] }] } }));
  assert.throws(() => parseInput(ResumeWriteSchema, { ...document(), configs: [{}] }));
  assert.throws(() => parseInput(ResumeUpdateSchema, { content: DEFAULT_RESUME }));
  await assert.rejects(() => readJson(new Request("http://localhost", { method: "POST", body: "0123456789" }), 5), /too large/);
});
test("two pending resumes survive debounce and edits during an in-flight save", async () => {
  let finish: (value: Response) => void = () => {};
  const calls: ResumeDocument[] = [];
  const store = repository(async (_url, init) => {
    const sent = JSON.parse(init!.body as string) as ResumeDocument;
    calls.push(sent);
    if (calls.length === 1) return new Promise<Response>(resolve => { finish = resolve; });
    return Response.json({ resume: { ...sent, revision: sent.revision + 1 } });
  });
  try {
    store.put(document());
    store.put(document("resume-b"));
    const inFlight = store.flush();
    store.put({ ...document(), title: "Edited while saving" });
    finish(Response.json({ resume: { ...document(), revision: 2 } }));
    await inFlight;
    assert.ok(store.state.pending["resume-a"]);
    assert.equal(store.state.pending["resume-a"].document.revision, 2);
    assert.equal(store.state.pending["resume-b"], undefined);
    await store.flush();
    assert.equal(calls.at(-1)?.revision, 2);
    assert.equal(calls.at(-1)?.title, "Edited while saving");
    assert.equal(Object.keys(store.state.pending).length, 0);
  } finally { store.dispose(); }
});
test("failed writes survive reload and remain isolated from guests and other accounts", async () => {
  const storage = memoryStorage();
  const store = new ResumeRepository("alice", storage, () => {}, async () => { throw new Error("offline"); });
  store.put(document());
  await store.flush();
  store.dispose();
  assert.equal(Object.keys(readRepository(storage, "alice").pending).length, 1);
  assert.equal(Object.keys(readRepository(storage, "bob").documents).length, 0);
  assert.equal(Object.keys(readRepository(storage, null).documents).length, 0);
});
test("revision conflicts retain the local version without repeated overwrite attempts", async () => {
  let calls = 0;
  const store = repository(async () => { calls++; return Response.json({ error: "Conflict" }, { status: 409 }); });
  try {
    store.put({ ...document(), title: "Local edits" });
    await store.flush();
    await store.flush();
    assert.equal(calls, 1);
    assert.equal(store.status(), "conflict");
    assert.equal(store.state.documents["resume-a"].title, "Local edits");
  } finally { store.dispose(); }
});

test("PDF saves enforce ownership, replace latest atomically, and record the real revision", async () => {
  const os = await import("node:os");
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "auto-resume-pdf-test-"));
  process.env.DATABASE_PATH = path.join(folder, "test.db");
  process.env.PDF_STORAGE_PATH = path.join(folder, "pdfs");
  const { db, sqlite } = await import("../apps/api/db/index");
  const { user, resume, generatedPdf } = await import("../apps/api/db/schema");
  const { saveGeneratedPdf, getLatestPdf, reconcilePdfFiles } = await import("../apps/api/lib/pdf-service");
  try {
    initializeDatabase(sqlite, migrations);
    const now = new Date();
    for (const id of ["alice", "bob"]) db.insert(user).values({ id, name: id, email: `${id}@internal.local`, createdAt: now, updatedAt: now }).run();
    db.insert(resume).values({ id: "owned-resume", userId: "alice", title: "Draft", content: JSON.stringify(DEFAULT_RESUME), configs: JSON.stringify([DEFAULT_CONFIG]), revision: 7, createdAt: now, updatedAt: now }).run();
    await assert.rejects(() => saveGeneratedPdf({ userId: "bob", resumeId: "owned-resume", buffer: Buffer.from("bad") }), /not found/);
    await assert.rejects(() => saveGeneratedPdf({ userId: "alice", resumeId: "owned-resume", configId: "unknown", buffer: Buffer.from("bad") }), /configuration/);
    await assert.rejects(() => saveGeneratedPdf({ userId: "alice", resumeId: "owned-resume", revision: 6, buffer: Buffer.from("bad") }), /changed/);
    const first = await saveGeneratedPdf({ userId: "alice", resumeId: "owned-resume", buffer: Buffer.from("%PDF-first") });
    const second = await saveGeneratedPdf({ userId: "alice", resumeId: "owned-resume", buffer: Buffer.from("%PDF-second") });
    assert.equal(first.id, second.id);
    assert.notEqual(first.filePath, second.filePath);
    assert.equal(second.sourceRevision, 7);
    assert.equal(db.select().from(generatedPdf).all().length, 1);
    assert.equal(fs.existsSync(path.join(folder, "pdfs", first.filePath)), false);
    const latest = await getLatestPdf("owned-resume", undefined, "alice");
    assert.equal(fs.readFileSync(latest!.absolutePath, "utf8"), "%PDF-second");
    fs.writeFileSync(path.join(folder, "pdfs", "alice", "orphan.pdf"), "orphan");
    reconcilePdfFiles();
    assert.equal(fs.existsSync(path.join(folder, "pdfs", "alice", "orphan.pdf")), false);
    assert.equal(fs.existsSync(latest!.absolutePath), true);
  } finally { sqlite.close(); fs.rmSync(folder, { recursive: true, force: true }); }
});

test("a retried create cannot discard edits made after a lost response", async () => {
  let calls = 0;
  const store = repository(async (_url, init) => {
    calls++;
    const sent = JSON.parse(init!.body as string) as ResumeDocument;
    return Response.json({ resume: calls === 1 ? document() : { ...sent, revision: 2 } });
  });
  try {
    store.put({ ...document(), title: "New edits after timeout" }, "create");
    await store.flush();
    assert.equal(store.state.pending["resume-a"].kind, "update");
    assert.equal(store.state.documents["resume-a"].title, "New edits after timeout");
    await store.flush();
    assert.equal(Object.keys(store.state.pending).length, 0);
    assert.equal(store.state.documents["resume-a"].title, "New edits after timeout");
  } finally { store.dispose(); }
});

test("invalid included items stay in the draft without blocking valid PDF content", async () => {
  const { assemble, itemErrors, newResume, replaceEntries } = await import("../apps/web2/src/model");
  const doc = newResume("Validation example", 0);
  doc.content = replaceEntries({
    ...doc.content,
    personalInfo: { name: "Jamie Rowan", location: "Tunis", description: "", contact: [] },
  }, "project", [
    { id: 1, title: "Visible project", projectLink: "example.com/portfolio" },
    { id: 2, title: " " },
    { id: 3, title: "Valid draft" },
  ]);
  doc.configs[0].selectedItems.project = [2, 1];
  const output = assemble(doc);
  const projects = output.sections?.find(section => section.type === "project");
  assert.deepEqual(projects?.body, [{ id: 1, title: "Visible project", projectLink: "https://example.com/portfolio" }]);
  assert.equal(doc.content.sections?.find(section => section.type === "project")?.body.length, 3);
  assert.ok(itemErrors("project", { id: 2, title: " " }).title);
  assert.deepEqual(itemErrors("project", { id: 3, title: "Valid draft" }), {});
});

test("PDF editing identifies each field in shared text spans and repeated dates", async () => {
  const { fieldInPdfText, pdfFields } = await import("../apps/web2/src/pdf-fields");
  const work = (id: number, jobTitle: string) => ({
    id, jobTitle, company: "Shared company", location: "Tunis",
    startDate: "2025", endDate: "2025", highlights: ["Improved availability"],
  });
  const fields = pdfFields({
    name: "Editable PDF", description: "Field matching", lastUpdate: "Today",
    sections: [{ type: "work_experience", body: [work(1, "Engineer"), work(2, "Team lead")] }],
  }, ["work_experience"], { work_experience: ["jobTitle", "company", "startDate", "endDate", "highlights"] });
  const text = "Engineer Shared company 2025 - 2025 Improved availability Team lead Shared company 2025 - 2025 Improved availability";
  const resolve = (fragment: string) => {
    const start = text.lastIndexOf(fragment);
    return fieldInPdfText(fields, text, start, start + fragment.length, start + 1, ["work_experience"]);
  };
  assert.equal(resolve("Shared company")?.id, 2);
  assert.equal(resolve("Shared company")?.field, "company");
  assert.equal(resolve("2025 - 2025")?.field, "startDate");
  assert.equal(resolve("2025")?.field, "endDate");
  assert.equal(resolve("availability")?.field, "highlights");
  const repeated = "Engineer Shared company 2025 - 2025 Improved availability Engineer Shared company 2025 - 2025 Improved availability";
  const repeatedFields = pdfFields({
    name: "Editable PDF", description: "Repeated job title", lastUpdate: "Today",
    sections: [{ type: "work_experience", body: [work(1, "Engineer"), work(2, "Engineer")] }],
  }, ["work_experience"], { work_experience: ["jobTitle", "company"] });
  const secondCompany = repeated.lastIndexOf("Shared company");
  assert.equal(fieldInPdfText(repeatedFields, repeated, secondCompany, secondCompany + 14, secondCompany + 1)?.id, 2);
  const dates = text.lastIndexOf("2025 - 2025");
  assert.equal(fieldInPdfText(fields, text, dates, dates + 11, dates + 5)?.field, "startDate");
});

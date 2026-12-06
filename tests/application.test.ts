import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { request, type APIRequestContext } from "playwright-core";
import { invitationSlot, invitationToken, validInvitation } from "../apps/api/lib/invitations";
import { DEFAULT_RESUME } from "../packages/domain/types/resumeTypes/defaults";
import { DEFAULT_CONFIG } from "../packages/domain/types/resumeTypes/config";

test("API authentication, isolation, revision checks, idempotent imports and logout", { timeout: 120_000 }, async () => {
  const socket = createServer();
  await new Promise<void>(resolve => socket.listen(0, "127.0.0.1", resolve));
  const port = (socket.address() as { port: number }).port;
  await new Promise<void>(resolve => socket.close(() => resolve()));
  const baseURL = `http://127.0.0.1:${port}`;
  const folder = mkdtempSync(path.join(os.tmpdir(), "auto-resume-application-"));
  // These are temporary test-only credentials; production secrets are never read.
  const password = randomBytes(24).toString("hex");
  const inviteSecret = randomBytes(32).toString("hex");
  const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production", DATABASE_PATH: path.join(folder, "app.db"), PDF_STORAGE_PATH: path.join(folder, "pdfs"), PDF_CACHE_PATH: path.join(folder, "cache"), AUTORESUME_API_ONLY: "1", INVITE_SECRET: inviteSecret, INVITE_TIME_ZONE: "UTC", BETTER_AUTH_SECRET: randomBytes(32).toString("hex"), BETTER_AUTH_URL: baseURL, PASSKEY_RP_ID: "127.0.0.1", PORT: String(port) };
  const migration = spawnSync(process.execPath, ["--import", "tsx", "apps/api/db/migrate.ts"], { env, encoding: "utf8" });
  assert.equal(migration.status, 0, migration.stdout + migration.stderr);
  const child = spawn(process.execPath, ["apps/api/dist/server.mjs"], { env, stdio: ["ignore", "pipe", "pipe"] });
  let logs = "";
  child.stdout.on("data", chunk => { logs += chunk; });
  child.stderr.on("data", chunk => { logs += chunk; });
  const clients: APIRequestContext[] = [];
  try {
    for (let attempt = 0; attempt < 100; attempt++) {
      try { if ((await fetch(baseURL + "/api/health/live")).ok) break; } catch { /* Server is starting. */ }
      if (attempt === 99) throw new Error(`Application did not start: ${logs}`);
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    const alice = await request.newContext({ baseURL });
    clients.push(alice);
    const bob = await request.newContext({ baseURL });
    clients.push(bob);
    const aliceName = `alice_${randomUUID().slice(0, 8)}`;
    for (const [context, username] of [[alice, aliceName], [bob, `bob_${randomUUID().slice(0, 8)}`]] as const) {
      const email = `${username}@example.com`;
      const data = { username, name: username, password, email };
      if (context === alice) assert.equal((await context.post("/api/auth/sign-up/email", { data })).status(), 403);
      const headers = { "x-resume-invitation": invitationToken(email, inviteSecret, new Date(), "UTC") };
      const result = await context.post("/api/auth/sign-up/email", { data, headers });
      assert.equal(result.status(), 200, await result.text());
      assert.equal((await result.json()).user.email, email);
    }
    assert.equal((await alice.post("/api/auth/sign-in/email", { headers: { origin: baseURL }, data: { email: `${aliceName}@example.com`, password } })).status(), 200);
    assert.equal((await alice.post("/api/auth/sign-in/username", { headers: { origin: baseURL }, data: { username: aliceName, password } })).status(), 200);
    const data = { id: `resume_${randomUUID()}`, title: "Private Alice Resume", content: { ...DEFAULT_RESUME, name: "Private Alice Resume", personalInfo: { name: "Alice", location: "Tunis", description: "Application PDF regression", contact: [] } }, configs: [DEFAULT_CONFIG] };
    const created = await alice.post("/api/resumes", { data });
    assert.equal(created.status(), 201, await created.text());
    const original = (await created.json()).resume;
    const health = await alice.get("/api/health");
    assert.equal(health.status(), 200, await health.text());
    assert.equal((await health.json()).status, "ok");
    const unchanged = await alice.put(`/api/resumes/${data.id}`, { data: { title: data.title, revision: 1 } });
    assert.equal((await unchanged.json()).resume.revision, 1);

    assert.equal((await bob.get(`/api/resumes/${data.id}`)).status(), 404);
    assert.equal((await bob.post("/api/compile", { headers: { "x-save-pdf": "true", "x-resume-id": data.id }, data: data.content })).status(), 404);
    assert.equal((await bob.get("/api/resumes", { headers: { "x-account-id": original.userId } })).status(), 401);
    assert.equal((await alice.post("/api/resumes", { data: { ...data, id: randomUUID(), content: "{malformed" } })).status(), 422);
    assert.equal((await alice.put(`/api/resumes/${data.id}`, { data: { title: "Updated title", revision: 1 } })).status(), 200);
    for (const revision of [1, 999]) assert.equal((await alice.put(`/api/resumes/${data.id}`, { data: { title: "stale", revision } })).status(), 409);
    if (spawnSync("typst", ["--version"]).status === 0) {
      const pdf = await alice.post("/api/compile", { headers: { "x-save-pdf": "true", "x-resume-id": data.id, "x-config-id": "default" }, data: data.content });
      assert.equal(pdf.status(), 200, `${await pdf.text()}\n${logs}`);
      assert.equal(pdf.headers()["x-pdf-stored"], "true");
      const reused = await alice.post("/api/compile", { headers: { "x-save-pdf": "true", "x-resume-id": data.id }, data: { ...data.content, lastUpdate: "metadata-changed" } });
      assert.equal(reused.status(), 200, await reused.text());
      assert.equal(reused.headers()["x-pdf-cache"], "hit");
      assert.equal(reused.headers()["x-content-hash"], pdf.headers()["x-content-hash"]);
      assert.deepEqual(await reused.body(), await pdf.body());

      const downloaded = await alice.get(`/api/resumes/${data.id}/pdf`);
      assert.equal(downloaded.status(), 200);
      assert.deepEqual(await downloaded.body(), await pdf.body());
      assert.equal((await bob.get(`/api/resumes/${data.id}/pdf`)).status(), 404);
    }
    const batch = { action: "import", batchId: randomUUID(), resumes: [{ ...data, id: undefined, title: "Imported once", content: { ...DEFAULT_RESUME, name: "Imported once" } }] };
    for (let attempt = 0; attempt < 2; attempt++) assert.equal((await alice.post("/api/resumes/sync", { data: batch })).status(), 200);
    assert.equal((await (await alice.get("/api/resumes")).json()).resumes.length, 2);
    assert.equal((await (await bob.get("/api/resumes")).json()).resumes.length, 0);
    assert.equal((await alice.get("/")).status(), 404);
    assert.equal((await alice.get("/main")).status(), 404);
    const signedOut = await alice.post("/api/auth/sign-out", { headers: { origin: baseURL }, data: {} });
    assert.equal(signedOut.status(), 200, await signedOut.text());
    assert.equal((await alice.get("/api/resumes")).status(), 401);
  } finally {
    await Promise.all(clients.map(client => client.dispose()));
    child.kill("SIGTERM");
    await new Promise<void>(resolve => child.exitCode !== null ? resolve() : child.once("exit", () => resolve()));
    rmSync(folder, { recursive: true, force: true });
  }
});

test("invite is bound to an email, date and quarter, in the configured timezone", () => {
  const secret = randomBytes(32).toString("hex");
  const time = new Date("2026-12-06T12:19:00Z");
  const email = "example@example.com";
  const token = invitationToken(email, secret, time);
  assert.equal(invitationSlot(time), "2026-12-06:13:2");
  assert.equal(validInvitation(token, " EXAMPLE@example.com ", secret, new Date("2026-12-06T12:29:59Z")), true);
  assert.equal(validInvitation(token, email, secret, new Date("2026-12-06T12:30:00Z")), false);
  assert.equal(validInvitation(token, email, secret, new Date("2026-12-07T12:19:00Z")), false);
  assert.equal(validInvitation(token, "other@example.com", secret, time), false);
});

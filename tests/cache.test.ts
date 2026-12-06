import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { CompileCache, contentHash } from "../apps/api/lib/compile-cache";

test("SHA-256 ignores object key order and preserves array order", () => {
  assert.equal(contentHash({ a: 1, b: { y: 2, x: 1 } }), contentHash({ b: { x: 1, y: 2 }, a: 1 }));
  assert.notEqual(contentHash([1, 2]), contentHash([2, 1]));
  assert.equal(contentHash({}).length, 64);
});
test("PDF cache deduplicates concurrent work, survives restart, and separates owners and renderer versions", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "resume-cache-test-"));
  let calls = 0;
  const compile = async () => { calls++; await new Promise(resolve => setTimeout(resolve, 20)); return Buffer.from("%PDF-fixture"); };
  try {
    const cache = new CompileCache(directory, "renderer-a");
    const results = await Promise.all([cache.get("alice", { a: 1 }, compile), cache.get("alice", { a: 1 }, compile)]);
    assert.equal(calls, 1);
    assert.equal(results[0].hash, results[1].hash);
    assert.deepEqual(results[0].buffer, results[1].buffer);
    assert.equal((await new CompileCache(directory, "renderer-a").get("alice", { a: 1 }, compile)).cached, true);
    assert.equal(calls, 1);
    await cache.get("bob", { a: 1 }, compile);
    await cache.get("alice", { a: 2 }, compile);
    await new CompileCache(directory, "renderer-b").get("alice", { a: 1 }, compile);
    assert.equal(calls, 4);
    await assert.rejects(() => cache.get("alice", { fail: true }, async () => { throw new Error("compiler unavailable"); }));
    await cache.get("alice", { fail: true }, compile);
    assert.equal(calls, 5);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

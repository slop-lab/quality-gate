import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { cacheKey, JsonFileRuleCacheStore } from "./cache.js";

test("rule cache persists values and isolates rule namespaces", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-cache-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const first = new JsonFileRuleCacheStore(root);
  await first.forRule("docs/valid-reference").set("path", { parsed: true });

  const restarted = new JsonFileRuleCacheStore(root);
  assert.deepEqual(
    await restarted.forRule("docs/valid-reference").get("path"),
    { parsed: true },
  );
  assert.equal(await restarted.forRule("other/rule").get("path"), undefined);

  await restarted.clearRule("docs/valid-reference");
  assert.equal(
    await new JsonFileRuleCacheStore(root)
      .forRule("docs/valid-reference")
      .get("path"),
    undefined,
  );
});

test("cacheKey is content addressed", () => {
  assert.equal(
    cacheKey("a", new TextEncoder().encode("b")),
    cacheKey("a", "b"),
  );
  assert.notEqual(cacheKey("a", "b"), cacheKey("a", "c"));
});

test("concurrent cache writers publish complete JSON without sharing temporary files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-cache-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new JsonFileRuleCacheStore(root);
  await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      store.forRule("external/prettier").set(`file${index}`, index),
    ),
  );
  for (let index = 0; index < 10; index += 1)
    assert.equal(
      await store.forRule("external/prettier").get<number>(`file${index}`),
      index,
    );
  const restarted = new JsonFileRuleCacheStore(root).forRule(
    "external/prettier",
  );
  for (let index = 0; index < 10; index += 1)
    assert.equal(await restarted.get(`file${index}`), index);
});

test("cache namespaces remain distinct when their IDs have the same sanitized spelling", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-cache-namespaces-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const store = new JsonFileRuleCacheStore(root);
  const first = store.forRule("docs/name__extra");
  const second = store.forRule("docs__name/extra");
  await first.set("path", "first");
  await second.set("path", "second");
  assert.equal(await store.forRule("docs/name__extra").get("path"), "first");
  await store.clearRule("docs__name/extra");
  assert.equal(await store.forRule("docs/name__extra").get("path"), "first");
  assert.equal(await store.forRule("docs__name/extra").get("path"), undefined);
});

test("cache mutations can retry after a filesystem obstruction is removed", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-cache-retry-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, "cache");
  await writeFile(directory, "not a directory");
  const cache = new JsonFileRuleCacheStore(directory).forRule(
    "files/max-bytes",
  );
  const attempts = await Promise.allSettled([
    cache.set("first", "blocked"),
    cache.set("second", "also blocked"),
  ]);
  assert.deepEqual(
    attempts.map(({ status }) => status),
    ["rejected", "rejected"],
  );
  await rm(directory);
  await cache.set("retry", { valid: true });
  const restarted = new JsonFileRuleCacheStore(directory).forRule(
    "files/max-bytes",
  );
  assert.equal(await restarted.get("first"), undefined);
  assert.equal(await restarted.get("second"), undefined);
  assert.deepEqual(await restarted.get("retry"), { valid: true });
});

test("current behavior (Q7): malformed rule cache fails until explicitly cleared", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-cache-corrupt-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const ruleId = "docs/valid-reference";
  const store = new JsonFileRuleCacheStore(root);
  await store.forRule(ruleId).set("paths", ["guide.md"]);
  const [entry] = await readdir(root);
  assert.ok(entry);
  await writeFile(join(root, entry), "{");
  await assert.rejects(store.forRule(ruleId).get("paths"), SyntaxError);

  await store.clearRule(ruleId);
  assert.equal(await store.forRule(ruleId).get("paths"), undefined);
  await store.forRule(ruleId).set("paths", ["guide.md"]);
  const restarted = new JsonFileRuleCacheStore(root).forRule(ruleId);
  assert.deepEqual(await restarted.get("paths"), ["guide.md"]);
});

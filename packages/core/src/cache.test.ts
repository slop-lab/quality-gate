import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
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

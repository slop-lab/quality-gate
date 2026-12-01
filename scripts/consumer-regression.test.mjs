// @ts-check
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  compare,
  consumers,
  loadFixtures,
  scan,
  writeFixture,
} from "./consumer-regression.mjs";

const entry = fileURLToPath(
  new URL("../packages/cli/dist/index.mjs", import.meta.url),
);

for (const consumer of consumers) {
  test(`full rule scan preserves reviewed ${consumer} findings`, async (t) => {
    const temporary = await mkdtemp(join(tmpdir(), "qg-regression-"));
    t.after(() => rm(temporary, { recursive: true, force: true }));
    const root = join(temporary, consumer);
    const fixture = (await loadFixtures())[consumer];
    assert.ok(fixture);
    await writeFixture(root, fixture);
    const { findings } = await scan(entry, root);
    assert.deepEqual(compare(fixture.expected, findings), {
      removed: [],
      added: [],
    });
  });
}

test("diagnostic comparison ignores order, not duplicates, coordinates or text", () => {
  const finding = {
    ruleId: "docs/valid-reference",
    severity: "error",
    path: "guide.md",
    line: 4,
    column: 2,
    endLine: 4,
    endColumn: 11,
    message: "Local target is missing.",
  };
  const moved = { ...finding, endColumn: 12 };
  const reworded = { ...finding, message: "The local target is missing." };
  assert.deepEqual(compare([finding, moved], [moved, finding]), {
    removed: [],
    added: [],
  });
  assert.deepEqual(compare([finding, finding], [moved, reworded]), {
    removed: [finding, finding],
    added: [reworded, moved],
  });
});

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { rm, writeFile } from "node:fs/promises";
import { test } from "node:test";
import {
  createFixture,
  type RunRuleOptions,
  runRule,
} from "@slop-lab/qg-rule-test-utils";
import {
  type AkbSpecOptions,
  akbSpecRule,
  createAkbSpecRule,
} from "./index.js";

const header = "<!-- akb-spec:format:v1 -->\n";
const block = (id: string, body = "A requirement.") =>
  `<!-- akb-spec:v1:${id} -->\n${body}\n<!-- /akb-spec:v1:${id} -->\n`;
const inventory = "spec/review-inventory.md";
const claims = "spec/claims.md";
const evidence = "src/evidence file.ts";
const entry =
  "| `example` | [Example](claims.md#example) | P1 | Area | [Evidence](../src/evidence%20file.ts#L1) | Pending |";
const batch = "| One | [Claims](claims.md) | 1 | Pending |";
const review = (entries = entry, batches = batch) => `${header}
## Block inventory

| Block ID | Title | Importance | Area | Evidence (file and test) | Decision needed |
| --- | --- | --- | --- | --- | --- |
${entries}

## Proposed review batches

| Batch | Scope | Blocks | Owner discussion |
| --- | --- | --- | --- |
${batches}
`;
const valid = {
  [claims]: header + block("example"),
  [inventory]: review(),
  [evidence]: "export {};\n",
};

const run = (
  fixture: RunRuleOptions<AkbSpecOptions>["fixture"],
  options: Partial<RunRuleOptions<AkbSpecOptions>> = {},
) => runRule({ fixture, rule: akbSpecRule, severity: "error", ...options });

test("checks a complete inventory when opted in and supports normal severity overrides", async (t) => {
  const fixture = await createFixture(valid);
  t.after(() => fixture.cleanup());
  assert.deepEqual((await run(fixture)).diagnostics, []);
  await fixture.write(inventory, review(entry.replace("P1", "P4")));
  assert.deepEqual(
    (await run(fixture, { severity: undefined })).diagnostics,
    [],
  );
  const { diagnostics } = await run(fixture, {
    config: {
      overrides: [
        { files: [inventory], rules: { "akb/spec-documents": "warning" } },
      ],
    },
  });
  assert.deepEqual(
    diagnostics.map(({ path, line, severity, metadata }) => [
      path,
      line,
      severity,
      metadata?.code,
    ]),
    [[inventory, 7, "warning", "importance"]],
  );
});

test("checks association, importance, evidence, batch counts, and configured size limits", async (t) => {
  const fixture = await createFixture({
    ...valid,
    [claims]:
      header + block("example", "First line\r\n\r\nLast line") + block("other"),
    [inventory]: review(
      [
        entry
          .replace("claims.md#example", "unknown.md")
          .replace("P1", "P9")
          .replace("../src/evidence%20file.ts#L1", "../../outside.ts"),
        entry,
        entry
          .replace("`example`", "`orphan`")
          .replace("../src/evidence%20file.ts#L1", "../src/missing.ts"),
      ].join("\n"),
      batch.replace("| 1 |", "| 3 |"),
    ),
  });
  t.after(() => fixture.cleanup());
  const { diagnostics } = await run(fixture, {
    options: { maxBlockLines: 2, maxBatchBlocks: 1 },
  });
  assert.deepEqual(
    diagnostics.map(({ metadata }) => metadata?.code),
    [
      "block-size",
      "inventory-entry",
      "importance",
      "evidence",
      "inventory-entry",
      "inventory-entry",
      "evidence",
      "inventory-entry",
      "batch-size",
      "review-batch",
    ],
  );
  assert.match(diagnostics[0]?.message ?? "", /3 body lines/);
  assert.match(diagnostics.at(-1)?.message ?? "", /lists 3 blocks but only 2/);
});

test("reports duplicate anchors across files and refuses malformed UTF-8 and BOMs", async (t) => {
  const other = "spec/nested/other.md";
  const fixture = await createFixture({
    ...valid,
    [other]: valid[claims],
    "spec/bom.md": `\uFEFF${header}`,
    "spec/invalid.md": header,
  });
  t.after(() => fixture.cleanup());
  await writeFile(
    fixture.path("spec/invalid.md"),
    Buffer.concat([Buffer.from(header), Buffer.from([0xff])]),
  );
  const { diagnostics } = await run(fixture);
  assert.deepEqual(
    diagnostics.map(({ path, line, metadata }) => [path, line, metadata?.code]),
    [
      ["spec/bom.md", 1, "invalid-source"],
      ["spec/invalid.md", 1, "invalid-source"],
      [other, 2, "duplicate-anchor"],
    ],
  );
});

test("checks evidence deletions and renames in the index even when the worktree has the file", async (t) => {
  const fixture = await createFixture(valid);
  t.after(() => fixture.cleanup());
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: fixture.root });
  git("init", "--quiet");
  git("add", ".");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.test",
    "commit",
    "--quiet",
    "-m",
    "Fixture",
  );
  git("mv", evidence, "src/renamed.ts");
  await fixture.write(evidence, valid[evidence]);
  await fixture.write(
    inventory,
    review(entry.replace("evidence%20file.ts", "renamed.ts")),
  );
  assert.deepEqual((await run(fixture)).diagnostics, []);
  const result = await run(fixture, { staged: true });
  assert.ok(
    result.changes.some(
      (change) => change.status === "renamed" && change.oldPath === evidence,
    ),
  );
  assert.deepEqual(
    result.diagnostics.map(({ path, metadata }) => [path, metadata?.code]),
    [[inventory, "evidence"]],
  );
});

test("reports a missing inventory and ignores lookalike tables inside fences", async (t) => {
  const fixture = await createFixture(valid);
  t.after(() => fixture.cleanup());
  await fixture.write(
    inventory,
    `${header}\n~~~md\n${review().slice(header.length)}~~~\n`,
  );
  assert.deepEqual(
    (await run(fixture)).diagnostics.map(({ metadata }) => metadata?.code),
    ["inventory-table", "inventory-table"],
  );
  await rm(fixture.path(inventory));
  assert.deepEqual(
    (await run(fixture)).diagnostics.map(({ metadata }) => metadata?.code),
    ["missing-inventory"],
  );
});

test("lets a reference extension resolve anchors and rejects a partial index", async (t) => {
  const fixture = await createFixture(valid);
  t.after(() => fixture.cleanup());
  const rule = createAkbSpecRule(async (_context, blocks) => {
    const target = blocks.get("example");
    assert.equal(target?.path, claims);
    return [{ path: evidence, line: 1, message: "Test extension diagnostic" }];
  });
  assert.deepEqual(
    (await run(fixture, { rule })).diagnostics.map(({ path, metadata }) => [
      path,
      metadata?.code,
    ]),
    [[evidence, "source-reference"]],
  );
  await fixture.write(claims, `${header}<!-- akb-spec:v1:example -->\n`);
  assert.deepEqual(
    (await run(fixture, { rule })).diagnostics.map(
      ({ metadata }) => metadata?.code,
    ),
    ["unclosed-block"],
  );
});

test("configured nested spec roots ignore directory inventories and resolve links locally", async (t) => {
  const fixture = await createFixture({
    "docs/specs/claims.md": valid[claims],
    "docs/specs/DIRECTORY.md": "# Repository directory inventory\n",
    "docs/specs/nested/DIRECTORY.md": "# Nested directory inventory\n",
    "docs/specs/review-inventory.md": review(
      entry.replace("../src/", "../../src/"),
    ),
    [evidence]: valid[evidence],
    "spec/ordinary.md": "# Not enrolled\n",
  });
  t.after(() => fixture.cleanup());
  const { diagnostics } = await run(fixture, {
    options: { specPaths: ["docs/specs/"] },
  });
  assert.deepEqual(diagnostics, []);
});

test("review batches can use multiple tables, span documents, and share a document without double counting", async (t) => {
  const entries = [
    entry,
    entry.replace("`example`", "`extra`"),
    entry.replace("`example`", "`another`").replace("claims.md", "other.md"),
  ].join("\n");
  const batches = [
    "| Cross-file topic | [Claims](claims.md), [Other](other.md) | 1 | Pending |",
    "",
    "### Separate review",
    "",
    "| Batch | Scope | Blocks | Owner discussion |",
    "| --- | --- | --- | --- |",
    "| First claims topic | [Claims](claims.md) | 1 | Pending |",
    "| Second claims topic | [Claims](claims.md) | 1 | Pending |",
  ].join("\n");
  const fixture = await createFixture({
    ...valid,
    [claims]: valid[claims] + block("extra"),
    "spec/other.md": header + block("another"),
    [inventory]: review(entries, batches),
  });
  t.after(() => fixture.cleanup());
  const options = { options: { maxBatchBlocks: 1 } };
  assert.deepEqual((await run(fixture, options)).diagnostics, []);
  await fixture.write(
    inventory,
    review(entries, batches.replace(", [Other](other.md)", "")),
  );
  assert.deepEqual(
    (await run(fixture, options)).diagnostics.map(({ message }) => message),
    [
      "Batch for spec/claims.md lists 1 blocks but only 0 can be assigned without double counting.",
      "Add 1 unassigned blocks from spec/other.md to the review batches.",
    ],
  );
});

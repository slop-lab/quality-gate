import assert from "node:assert/strict";
import { test } from "node:test";
import { createFixture, runRule } from "@slop-lab/qg-rule-test-utils";
import { noNestedGitignorePatternsRule } from "./nested-gitignore.js";

test("suggests local placements without changing pattern scope or negation", async (t) => {
  const fixture = await createFixture({
    ".gitignore": [
      "\uFEFF# root comment/example/*/build",
      "node_modules/",
      "**/cache/build/",
      "/build/  ",
      "packages/*/node_modules",
      "src/packages/*/node_modules",
      "!/src/modules/packages/*/keep/",
      String.raw`\#src/\[tools\]/*/output`,
      "src/#tools/*/output",
      String.raw`\#pkg/a\ b/lib\*/keep\?.txt`,
      String.raw`a\*b*/tools/cache`,
      String.raw`\.\./tools/cache`,
    ].join("\r\n"),
    "src/.gitignore": "/packages/*/node_modules\n/modules/packages/*/output/\n",
    "node_modules/dependency/.gitignore": "lib/generated/tools/*/out\n",
  });
  t.after(() => fixture.cleanup());
  assert.deepEqual(
    (await runRule({ fixture, rule: noNestedGitignorePatternsRule }))
      .diagnostics,
    [],
  );

  const { diagnostics } = await runRule({
    fixture,
    rule: noNestedGitignorePatternsRule,
    severity: "error",
  });
  assert.deepEqual(
    diagnostics.map(({ path, line, suggestedFix }) => [
      path,
      line,
      suggestedFix?.message.match(/to (.*) as (".*"),/)?.slice(1),
    ]),
    [
      [".gitignore", 6, ["src/.gitignore", '"/packages/*/node_modules"']],
      [".gitignore", 7, ["src/modules/.gitignore", '"!/packages/*/keep/"']],
      [
        ".gitignore",
        8,
        ["#src/.gitignore", JSON.stringify(String.raw`/\[tools\]/*/output`)],
      ],
      [".gitignore", 9, ["src/.gitignore", '"/#tools/*/output"']],
      [
        ".gitignore",
        10,
        ["#pkg/a b/.gitignore", JSON.stringify(String.raw`/lib\*/keep\?.txt`)],
      ],
      [
        "src/.gitignore",
        2,
        ["src/modules/.gitignore", '"/packages/*/output/"'],
      ],
    ],
  );
});

test("changed scans check the rename destination but not deletions or unchanged files", async (t) => {
  const fixture = await createFixture({
    ".gitignore": "src/packages/*/node_modules\n",
    "src/.gitignore": "modules/packages/*/output\n",
    "project/.gitignore": "modules/packages/*/output\n",
  });
  t.after(() => fixture.cleanup());

  const { diagnostics } = await runRule({
    fixture,
    rule: noNestedGitignorePatternsRule,
    severity: "error",
    mode: "changed",
    changes: [
      { status: "renamed", oldPath: "old/.gitignore", path: "src/.gitignore" },
      { status: "deleted", path: ".gitignore" },
    ],
  });
  assert.deepEqual(
    diagnostics.map(({ path }) => path),
    ["src/.gitignore"],
  );
});

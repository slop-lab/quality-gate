import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { rm } from "node:fs/promises";
import { test } from "node:test";
import { promisify } from "node:util";
import { runQualityGate } from "@slop-lab/qg-core";
import { createFixture } from "@slop-lab/qg-rule-test-utils";
import { parseDirectoryMd } from "./directory-md.js";
import { directoryMdPolicyRule as rule } from "./directory-md-policy.js";

const exec = promisify(execFile);
const id = rule.metadata.id;
const config = {
  rules: {
    [id]: {
      severity: "error" as const,
      options: { ignoredPaths: ["**/lock.json"] },
    },
  },
};

function scan(root: string, staged = false) {
  return runQualityGate({
    root,
    staged,
    mode: staged ? "changed" : "full",
    config,
    rules: [rule],
  });
}

function document(rows = "", directories = "") {
  return `# Package inventory

## Overview

### Purpose

Describe the packages.

### Rationale

Packages share a layout.

### Responsibilities

Explain the package layout.

${directories ? `## Directories\n\n${directories}\n\n` : ""}## Files

${rows}
`;
}

test("staged inventories use index content; worktree inventories accept covered descendants", async (t) => {
  const fixture = await createFixture({
    ".gitignore": "ignored.txt\nforced.txt\n",
    "DIRECTORY.md": document(
      "- `forced.txt`: A tracked file.\n- `deleted.txt`: A file removed from the working tree.",
      "- `pkg/src/`: Shared source.\n- `child/`: Delegated inventory.",
    ),
    "pkg/package.json": "{}",
    "pkg/src/index.txt": "source",
    "pkg/lock.json": "{}",
    "forced.txt": "tracked despite ignore",
    "deleted.txt": "delete from working tree",
    "child/DIRECTORY.md": document("- `build.txt`: Build instructions."),
    "child/build.txt": "build",
  });
  t.after(() => fixture.cleanup());
  const git = (...args: string[]) => exec("git", args, { cwd: fixture.root });
  await git("init", "--quiet");
  await git("add", "-A", "--force");
  await rm(fixture.path("deleted.txt"));
  await fixture.write("ignored.txt", "not scanned");
  await fixture.write("pkg/src/scratch.txt", "covered by directory");
  await fixture.write("child/private.txt", "not covered by the parent");
  await fixture.write("local.txt", "allowed");
  await fixture.write("wrong.txt", "only a preceding directive");
  const staged = await fixture.read("DIRECTORY.md");
  await fixture.write(
    "DIRECTORY.md",
    `${staged}- \`local.txt\`: Draft. <!-- qg-suppress-line ${id}: Local draft. -->\n<!-- qg-suppress-next-line ${id}: Not on the bullet. -->\n- \`wrong.txt\`: Draft.\n`,
  );

  assert.deepEqual((await scan(fixture.root, true)).diagnostics, []);
  await fixture.write("pkg/undocumented.txt", "tracked without an entry");
  await git("add", "pkg/undocumented.txt");
  const full = await scan(fixture.root);
  assert.deepEqual(full.diagnostics.map(({ message }) => message).sort(), [
    "Inventory pattern matches no path: deleted.txt.",
    "List child/private.txt in child/DIRECTORY.md.",
    "List pkg/undocumented.txt in DIRECTORY.md.",
    `Untracked path wrong.txt requires a ${id} line suppression with a reason on a matching inventory bullet.`,
  ]);
});

test("a rename rechecks the inventory that owned the old path", async (t) => {
  const fixture = await createFixture({
    "DIRECTORY.md": document(
      "",
      ["- `old/`: Old directory.", "- `new/`: New directory."].join("\n"),
    ),
    "old/DIRECTORY.md": document("- `moved.txt`: Original location."),
    "old/moved.txt": "same contents",
    "new/DIRECTORY.md": document("- `moved.txt`: New location."),
  });
  t.after(() => fixture.cleanup());
  const git = (...args: string[]) => exec("git", args, { cwd: fixture.root });
  await git("init", "--quiet");
  await git("add", "-A");
  await git(
    "-c",
    "user.name=QG",
    "-c",
    "user.email=qg@example.test",
    "-c",
    "commit.gpgSign=false",
    "commit",
    "--quiet",
    "--no-verify",
    "-m",
    "Fixture",
  );
  await git("mv", "old/moved.txt", "new/moved.txt");
  const result = await scan(fixture.root, true);
  assert.deepEqual(
    result.diagnostics.map(({ path, message }) => [path, message]),
    [["old/DIRECTORY.md", "Inventory pattern matches no path: moved.txt."]],
  );
});

test("overview rendering ignores fenced headings and removes inline and multiline directives", () => {
  const source = document(
    `- \`draft.txt\`: Draft. <!-- qg-suppress-line ${id}: Local draft. -->`,
    "- `src/`: Project source.",
  ).replace(
    "## Directories",
    `### Integration Review

Review scope first.

### Implementation

\`\`\`markdown
## This is an example, not a heading
\`\`\`

## Directories`,
  );
  const parsed = parseDirectoryMd(
    `${source}\n## Details\n\n<!-- qg-suppress-start\n ${id}: Internal note. -->\nKeep this text.\n<!-- qg-suppress-end -->\n`,
  );
  assert.deepEqual(parsed.issues, []);
  assert.match(parsed.render(), /## Directories\n\n- `src\/`/);
  assert.doesNotMatch(parsed.render(), /## Files|## Details|draft\.txt/);
  const output = parsed.render({ role: "implementation", details: true });
  assert.match(
    output,
    /### Purpose[\s\S]*### Implementation[\s\S]*## This is an example[\s\S]*## Files[\s\S]*draft\.txt[\s\S]*## Details[\s\S]*Keep this text/,
  );
  assert.doesNotMatch(
    output,
    /qg-suppress|Local draft|Internal note|Integration Review/,
  );
});

test("required sections and single-line inventory bullets are enforced", () => {
  const source = document("- `../escape.txt`: Outside the directory.").replace(
    "### Rationale",
    "### Unexpected",
  );
  const { issues } = parseDirectoryMd(source, "detailed");
  assert(
    issues.some(({ message }) =>
      message.includes("Missing required heading: Rationale"),
    ),
  );
  assert(
    issues.some(({ message }) =>
      message.includes("Unknown DIRECTORY.md heading"),
    ),
  );
  assert(issues.some(({ message }) => message.includes("inventory bullet")));
  const mixed = parseDirectoryMd(
    document("- `src/`: Directory.", "- `main.ts`: File."),
  );
  assert.deepEqual(
    mixed.issues.map(({ message }) => message),
    [
      "Directory inventory patterns must end with '/'.",
      "Put directory inventory patterns under Directories, not Files.",
    ],
  );
});

test("concise inventories are checked by default without requiring a root document", async (t) => {
  const fixture = await createFixture({
    "README.md": "# Root\n",
    "entry.txt": "Root path that needs an inventory.\n",
    "child/DIRECTORY.md":
      "# Child\n\n## Overview\n\nOwns the child code.\n\n## Files\n\n- `stale.txt`: Old file.\n",
    "child/current.txt": "new path",
  });
  t.after(() => fixture.cleanup());
  const git = (...args: string[]) => exec("git", args, { cwd: fixture.root });
  await git("init", "--quiet");
  await git("add", ".");
  const options = { root: fixture.root, rules: [rule], mode: "full" as const };
  const messages = async (ruleOptions?: object) =>
    (
      await runQualityGate({
        ...options,
        config: ruleOptions
          ? { rules: { [id]: ["error", ruleOptions] } }
          : undefined,
      })
    ).diagnostics
      .map(({ message }) => message)
      .sort();
  assert.deepEqual(await messages(), [
    "Inventory pattern matches no path: stale.txt.",
    "List child/current.txt in child/DIRECTORY.md.",
  ]);
  assert.ok(
    (await messages({ requireRoot: true })).some((message) =>
      message.startsWith("Add DIRECTORY.md"),
    ),
  );
  assert.ok(
    (await messages({ mode: "detailed" })).includes(
      "Missing required heading: Purpose.",
    ),
  );
});

test("new directory documents validate before staging, with optional tracked-only scope", async (t) => {
  const fixture = await createFixture({
    "DIRECTORY.md": document(
      "",
      "- `app/`: Application.\n- `nested/`: Component.",
    ),
    "app/main.js": "export {};",
    "nested/existing.js": "export {};",
  });
  t.after(() => fixture.cleanup());
  const git = (...args: string[]) => exec("git", args, { cwd: fixture.root });
  await git("init", "--quiet");
  await git("add", ".");
  await fixture.write("app/new.js", "export {};");
  await fixture.write(
    "nested/DIRECTORY.md",
    document("- `existing.js`: Existing source."),
  );
  assert.deepEqual((await scan(fixture.root)).diagnostics, []);
  await fixture.write("nested/new.js", "export {};");
  assert.deepEqual(
    (await scan(fixture.root)).diagnostics.map(({ message }) => message),
    ["List nested/new.js in nested/DIRECTORY.md."],
  );
  const result = await runQualityGate({
    root: fixture.root,
    mode: "full",
    rules: [rule],
    config: { rules: { [id]: ["error", { trackedOnly: true }] } },
  });
  assert.deepEqual(result.diagnostics, []);
});

test("exclusions reject explicit listings and can be reversed per folder without a local inventory", async (t) => {
  const fixture = await createFixture({
    "DIRECTORY.md": document(
      [
        "- `.gitignore`: Excluded.",
        "- `pkg/*.json`: Includes a restored manifest, but skips compiler settings.",
        "- `pkg/ignored.test.ts`: Allowed by the document's ignoredPaths.",
        "- `pkg/*.generated.ts`: Excluded by folder configuration.",
      ].join("\n"),
      "- `pkg/tests/`: Excluded.",
    ),
    ".gitignore": "",
    ".gitattributes": "* text=auto\n",
    LICENSE: "License",
    "README.md": "Readme",
    "pnpm-lock.yaml": "",
    "pnpm-workspace.yaml": "",
    "pkg/package-lock.json": "{}",
    "pkg/package.json": "{}",
    "pkg/tsconfig.json": "{}",
    "pkg/tsconfig.build.json": "{}",
    "pkg/readme.generated.ts": "",
    "pkg/ignored.test.ts": "",
    "pkg/suite.spec.ts": "",
    "pkg/tests/example.txt": "test",
    "other/package.json": "{}",
    "other/readme.generated.ts": "source",
  });
  t.after(() => fixture.cleanup());
  await exec("git", ["init", "--quiet"], { cwd: fixture.root });
  await exec("git", ["add", "."], { cwd: fixture.root });
  const result = await runQualityGate({
    root: fixture.root,
    mode: "full",
    rules: [rule],
    config: {
      rules: { [id]: ["error", { ignoredPaths: ["pkg/ignored.test.ts"] }] },
      overrides: [
        {
          directory: "pkg",
          rules: {
            [id]: [
              "error",
              {
                includedPaths: ["**/package.json"],
                excludedPaths: ["**/*.generated.ts"],
              },
            ],
          },
        },
      ],
    },
  });
  assert.deepEqual(result.diagnostics.map(({ message }) => message).sort(), [
    "Inventory pattern matches only excluded paths: .gitignore (for example .gitignore).",
    "Inventory pattern matches only excluded paths: pkg/*.generated.ts (for example pkg/readme.generated.ts).",
    "Inventory pattern matches only excluded paths: pkg/tests/ (for example pkg/tests/).",
    "List other/readme.generated.ts in DIRECTORY.md.",
  ]);
});

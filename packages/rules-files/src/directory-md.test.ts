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

function document(rows = "") {
  return `# Package inventory

## Overview

### Purpose

Describe the packages.

### Rationale

Packages share a layout.

### Responsibilities

Explain the package layout.

## Files

${rows}
`;
}

test("staged inventories use index content; worktree inventories accept covered descendants", async (t) => {
  const fixture = await createFixture({
    ".gitignore": "ignored.txt\nforced.txt\n",
    "DIRECTORY.md": document(
      [
        "- `.gitignore`: Ignore patterns.",
        "- `forced.txt`: A tracked file.",
        "- `*/package.json`: Shared manifests.",
        "- `**/tests/`: Shared tests.",
        "- `deleted.txt`: A file removed from the working tree.",
        "- `child/`: Delegated inventory.",
      ].join("\n"),
    ),
    "pkg/package.json": "{}",
    "pkg/tests/spec.txt": "test",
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
  await fixture.write("pkg/tests/scratch.txt", "covered by directory");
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
  ).replace(
    "## Files",
    `### Integration Review

Review scope first.

### Implementation

\`\`\`markdown
## This is an example, not a heading
\`\`\`

## Files`,
  );
  const parsed = parseDirectoryMd(
    `${source}\n## Details\n\n<!-- qg-suppress-start\n ${id}: Internal note. -->\nKeep this text.\n<!-- qg-suppress-end -->\n`,
  );
  assert.deepEqual(parsed.issues, []);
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
});

test("concise inventories are checked by default without requiring a root document", async (t) => {
  const fixture = await createFixture({
    "README.md": "# Root\n",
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
    "DIRECTORY.md": document("- `app/`: Application.\n- `nested/`: Component."),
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

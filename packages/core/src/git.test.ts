import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import {
  buildDiffArgs,
  GitChangedProvider,
  GitIndexFileSystemProvider,
  GitWorkingTreeFileSystemProvider,
  parseNameStatus,
} from "./git.js";

const execFileAsync = promisify(execFile);

test("parseNameStatus parses regular entries", () => {
  assert.deepEqual(
    parseNameStatus("A\tsrc/new.ts\nM\tsrc/changed.ts\nD\tsrc/deleted.ts\n"),
    [
      { status: "added", path: "src/new.ts" },
      { status: "modified", path: "src/changed.ts" },
      { status: "deleted", path: "src/deleted.ts" },
    ],
  );
});

test("parseNameStatus parses rename similarity and endpoints", () => {
  assert.deepEqual(parseNameStatus("R91\tsrc/old.ts\tsrc/new.ts\n"), [
    {
      status: "renamed",
      path: "src/new.ts",
      oldPath: "src/old.ts",
      similarity: 91,
    },
  ]);
});

test("buildDiffArgs supports staged, working tree, and ref scans", () => {
  assert.deepEqual(buildDiffArgs({ root: ".", staged: true }), [
    "diff",
    "--cached",
    "--name-status",
    "-z",
    "--find-renames",
  ]);
  assert.deepEqual(buildDiffArgs({ root: ".", workingTree: true }), [
    "diff",
    "--name-status",
    "-z",
    "--find-renames",
  ]);
  assert.deepEqual(
    buildDiffArgs({ root: ".", base: "origin/main", head: "HEAD" }),
    ["diff", "--name-status", "-z", "--find-renames", "origin/main...HEAD"],
  );
});

test("GitIndexFileSystemProvider reads staged content instead of working tree content", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-git-index-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await execFileAsync("git", ["init", "-q"], { cwd: root });
  await writeFile(join(root, "doc.md"), "staged/value\n");
  await execFileAsync("git", ["add", "doc.md"], { cwd: root });
  await writeFile(join(root, "doc.md"), "unstaged/value\n");

  const fs = new GitIndexFileSystemProvider(root);
  assert.equal(await fs.readFile("doc.md"), "staged/value\n");
  assert.equal(await fs.isFile("doc.md"), true);
  assert.deepEqual(await fs.readDirectory("."), [
    { name: "doc.md", path: "doc.md", type: "file" },
  ]);
});

test("working-tree listings use Git ignore rules and stay relative to the scan root", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-git-tree-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args: string[]) => execFileAsync("git", args, { cwd: root });
  await git("init", "-q");
  await mkdir(join(root, "app", "build"), { recursive: true });
  await writeFile(join(root, ".gitignore"), "/app/build/\n");
  await writeFile(join(root, "outside.txt"), "outside");
  await writeFile(join(root, "app", "source.txt"), "source");
  await writeFile(join(root, "app", "build", "kept.txt"), "staged");
  await git("add", "-f", "app/build/kept.txt");
  await writeFile(join(root, "app", "build", "kept.txt"), "working tree");
  await writeFile(join(root, "app", "build", "generated.txt"), "ignored");
  await writeFile(join(root, "app", "deleted.txt"), "deleted");
  await git("add", "-f", "app/deleted.txt");
  await rm(join(root, "app", "deleted.txt"));

  const fs = new GitWorkingTreeFileSystemProvider(join(root, "app"));
  assert.deepEqual(
    (await fs.readDirectory(".")).map((entry) => entry.path).sort(),
    ["build", "source.txt"],
  );
  assert.deepEqual(
    (await fs.readDirectory("build")).map((entry) => entry.path),
    ["build/kept.txt"],
  );
  assert.equal(await fs.readFile("build/kept.txt"), "working tree");
});

test("NUL status records preserve tabs, Unicode, newlines and rename endpoints", () => {
  assert.deepEqual(
    parseNameStatus("A\0한글.ts\0R100\0old\tname.ts\0new\nname.ts\0"),
    [
      { status: "added", path: "한글.ts" },
      {
        status: "renamed",
        oldPath: "old\tname.ts",
        path: "new\nname.ts",
        similarity: 100,
      },
    ],
  );
});

test("real staged paths are decoded without Git quoting and index directory existence works", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-index-paths-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { mkdir } = await import("node:fs/promises");
  await mkdir(join(root, "docs"));
  await writeFile(join(root, "docs", "한글.md"), "text");
  await execFileAsync("git", ["init", "--quiet"], { cwd: root });
  await execFileAsync("git", ["add", "."], { cwd: root });
  assert.equal(
    (await new GitChangedProvider().getChanged({ root, staged: true }))[0]
      ?.path,
    "docs/한글.md",
  );
  const fs = new GitIndexFileSystemProvider(root);
  assert.equal(await fs.exists("docs"), true);
  assert.equal(await fs.exists("missing"), false);
});

test("staged directory lookup treats names literally and excludes exact file matches", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-index-literal-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { mkdir } = await import("node:fs/promises");
  for (const directory of ["docs[1]", "docs1", "docs2"])
    await mkdir(join(root, directory));
  await writeFile(join(root, "docs[1]", "policy.md"), "literal");
  await writeFile(join(root, "docs1", "other.md"), "other");
  await writeFile(join(root, "docs2", "other.md"), "other");
  await writeFile(join(root, "file.md"), "file");
  await execFileAsync("git", ["init", "--quiet"], { cwd: root });
  await execFileAsync("git", ["add", "."], { cwd: root });
  const fs = new GitIndexFileSystemProvider(root);
  assert.deepEqual(await fs.readDirectory("docs[1]"), [
    { name: "policy.md", path: "docs[1]/policy.md", type: "file" },
  ]);
  assert.deepEqual(await fs.readDirectory("docs[1]/"), [
    { name: "policy.md", path: "docs[1]/policy.md", type: "file" },
  ]);
  assert.equal(await fs.isDirectory("docs[2]"), false);
  assert.equal(await fs.isDirectory("file.md"), false);
});

test("working-tree selection compares against the index, excluding staged-only and untracked files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-git-working-tree-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args: string[]) => execFileAsync("git", args, { cwd: root });
  await git("init", "--quiet");
  await writeFile(join(root, "staged-only.txt"), "index\n");
  await writeFile(join(root, "partially-staged.txt"), "index\n");
  await git("add", ".");
  await writeFile(join(root, "partially-staged.txt"), "worktree\n");
  await writeFile(join(root, "untracked.txt"), "untracked\n");

  assert.deepEqual(
    await new GitChangedProvider().getChanged({ root, workingTree: true }),
    [{ path: "partially-staged.txt", status: "modified" }],
  );
});

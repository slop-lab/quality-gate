import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { NodeProcessProvider } from "@slop-lab/qg-core";
import { createNodeTestCommand } from "./index.js";

test("Node test commands expand and deduplicate paths and run with the packaged reporter independently", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-node-command-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "tests with spaces"));
  const file = join(root, "tests with spaces/pass.test.mjs");
  await writeFile(
    file,
    "import {test} from 'node:test'; test('passes',()=>{});",
  );
  const command = createNodeTestCommand(root, {
    name: "tests",
    type: "node-test",
    files: ["tests with spaces/*.test.mjs", "tests with spaces/pass.test.mjs"],
  });
  assert.equal(command.command, process.execPath);
  assert.equal(command.env?.NODE_TEST_CONTEXT, undefined);
  assert.deepEqual(command.args.slice(2), [file]);
  assert.match(
    command.args[1] ?? "",
    /^--test-reporter=file:\/\/.*node-test-reporter\.m?js$/,
  );
  const result = await new NodeProcessProvider().exec({
    ...command,
    cwd: root,
  });
  assert.equal(result.exitCode, 0, result.stderr);
  assert.equal(result.stdout, "PASS\n");
  assert.throws(
    () =>
      createNodeTestCommand(root, {
        name: "missing",
        type: "node-test",
        files: ["missing/*.test.mjs"],
      }),
    /No test files matched/,
  );
});

test("a failing Git fixture leaves the hook repository index and HEAD untouched", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-hook-index-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const outer = join(root, "outer");
  const inner = join(root, "inner");
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const commit = [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "--quiet",
    "--no-gpg-sign",
  ];
  for (const dir of [outer, inner]) {
    await mkdir(dir);
    git(dir, "init", "--quiet", "--template=");
  }
  await writeFile(join(outer, "README.md"), "# Outer\n");
  git(outer, "add", "README.md");
  git(outer, ...commit, "-m", "Baseline");
  await writeFile(join(outer, "pending.txt"), "staged by the caller\n");
  git(outer, "add", "pending.txt");
  const indexPath = join(outer, ".git", "index");
  const head = git(outer, "rev-parse", "HEAD");
  const index = await readFile(indexPath);
  await writeFile(
    join(inner, "fixture.test.mjs"),
    `import { execFileSync } from "node:child_process";
import { test } from "node:test";
test("fixture", () => {
  execFileSync("git", ["add", "--all"]);
  execFileSync("git", ${JSON.stringify([...commit, "-m", "Fixture"])});
  throw new Error("Intentional fixture failure");
});`,
  );
  const command = createNodeTestCommand(inner, {
    name: "Git fixture",
    type: "node-test",
    files: ["fixture.test.mjs"],
  });
  const hookEnv = {
    GIT_DIR: join(outer, ".git"),
    GIT_INDEX_FILE: indexPath,
    GIT_WORK_TREE: outer,
  };
  const saved = Object.entries(hookEnv).map(
    ([key, value]) => [key, process.env[key], value] as const,
  );
  for (const [key, , value] of saved) process.env[key] = value;
  const result = await new NodeProcessProvider()
    .exec({ ...command, cwd: inner })
    .finally(() => {
      for (const [key, previous] of saved) {
        if (previous === undefined) delete process.env[key];
        else process.env[key] = previous;
      }
    });
  assert.equal(result.exitCode, 1);
  assert.match(result.stdout, /Intentional fixture failure/);
  assert.equal(git(inner, "log", "-1", "--format=%s"), "Fixture");
  assert.equal(git(outer, "rev-parse", "HEAD"), head);
  assert.deepEqual(await readFile(indexPath), index);
});

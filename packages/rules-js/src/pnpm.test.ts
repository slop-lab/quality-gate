import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { NodeProcessProvider, type ProcessProvider } from "@slop-lab/qg-core";
import {
  assertDiagnostic,
  createFixture,
  runRule,
} from "@slop-lab/qg-rule-test-utils";
import { noNpmLockWithPnpmRule, pnpmLockfileIsCurrentRule } from "./pnpm.js";

test("reports package-lock.json when pnpm workspace is present", async (t) => {
  const fixture = await createPnpmFixture({ "package-lock.json": "{}\n" });
  t.after(() => fixture.cleanup());

  const result = await runRule({
    fixture,
    rule: noNpmLockWithPnpmRule,
    mode: "full",
  });

  assert.equal(result.diagnostics.length, 1);
  assertDiagnostic(result.diagnostics[0], {
    ruleId: "package-manager/no-npm-lock-with-pnpm",
    severity: "error",
    path: "package-lock.json",
    scope: "repo",
  });
});

test("changed scan only checks npm lock rule for relevant changes", async (t) => {
  const fixture = await createPnpmFixture({ "package-lock.json": "{}\n" });
  t.after(() => fixture.cleanup());

  const result = await runRule({
    fixture,
    rule: noNpmLockWithPnpmRule,
    mode: "changed",
    changes: [{ status: "modified", path: "README.md" }],
  });

  assert.equal(result.diagnostics.length, 0);
});

test("changed scan reports npm lock rule when package-lock.json changed", async (t) => {
  const fixture = await createPnpmFixture({ "package-lock.json": "{}\n" });
  t.after(() => fixture.cleanup());

  const result = await runRule({
    fixture,
    rule: noNpmLockWithPnpmRule,
    mode: "changed",
    changes: [{ status: "added", path: "package-lock.json" }],
  });

  assert.equal(result.diagnostics.length, 1);
});

test("pnpm lockfile rule passes when pnpm leaves lockfile unchanged", async (t) => {
  const fixture = await createPnpmFixture();
  t.after(() => fixture.cleanup());

  const result = await runRule({
    fixture,
    rule: pnpmLockfileIsCurrentRule,
    mode: "full",
    process: noOpProcess,
  });

  assert.equal(result.diagnostics.length, 0);
});

test("pnpm lockfile rule reports when pnpm rewrites lockfile", async (t) => {
  const fixture = await createPnpmFixture();
  t.after(() => fixture.cleanup());

  const process: ProcessProvider = {
    async exec(options) {
      await writeFile(
        join(options.cwd, "pnpm-lock.yaml"),
        "lockfileVersion: '10.0'\nrewritten: true\n",
      );
      return { exitCode: 0, stdout: "", stderr: "" };
    },
  };

  const result = await runRule({
    fixture,
    rule: pnpmLockfileIsCurrentRule,
    mode: "full",
    process,
  });

  assert.equal(result.diagnostics.length, 1);
  assertDiagnostic(result.diagnostics[0], {
    ruleId: "pnpm/lockfile-is-current",
    severity: "error",
    path: "pnpm-lock.yaml",
    scope: "repo",
  });
});

test("changed scan only checks pnpm lockfile rule for relevant changes", async (t) => {
  const fixture = await createPnpmFixture({
    "pnpm-workspace.yaml":
      'patchedDependencies:\n  dependency@1.0.0: "./patches/used.patch"\n',
  });
  t.after(() => fixture.cleanup());
  let calls = 0;

  const process: ProcessProvider = {
    async exec() {
      calls += 1;
      return { exitCode: 0, stdout: "", stderr: "" };
    },
  };

  const result = await runRule({
    fixture,
    rule: pnpmLockfileIsCurrentRule,
    mode: "changed",
    changes: [{ status: "modified", path: "patches/unrelated.patch" }],
    process,
  });

  assert.equal(result.diagnostics.length, 0);
  assert.equal(calls, 0);
});

test("a staged patch edit invalidates the lockfile despite an unstaged correction", async (t) => {
  const patch = "patches/value.diff";
  const archive = "qg-patch-fixture-1.0.0.tgz";
  const patchContent = (value: number) =>
    [
      "diff --git a/index.js b/index.js",
      "--- a/index.js",
      "+++ b/index.js",
      "@@ -1 +1 @@",
      "-module.exports = 1;",
      `+module.exports = ${value};`,
      "",
    ].join("\n");
  const fixture = await createFixture({
    "package.json": JSON.stringify({
      name: "patch-workspace",
      private: true,
      dependencies: { "qg-patch-fixture": `file:${archive}` },
    }),
    "dependency/package.json": '{"name":"qg-patch-fixture","version":"1.0.0"}',
    "dependency/index.js": "module.exports = 1;\n",
    "pnpm-workspace.yaml": `patchedDependencies:\n  qg-patch-fixture@1.0.0: "./${patch}"\n`,
    [patch]: patchContent(2),
  });
  t.after(() => fixture.cleanup());
  const exec = promisify(execFile);
  const cwd = fixture.root;
  const process = new NodeProcessProvider();
  const env = { npm_config_offline: "true" };
  await exec("npm", ["pack", "./dependency", "--ignore-scripts", "--offline"], {
    cwd,
  });
  const initial = await process.exec({
    command: "pnpm",
    args: ["install", "--lockfile-only", "--ignore-scripts"],
    cwd,
    env,
  });
  assert.equal(initial.exitCode, 0, initial.stderr || initial.stdout);
  await exec("git", ["init", "--quiet"], { cwd });
  await exec(
    "git",
    [
      "add",
      "-f",
      "--",
      "package.json",
      archive,
      patch,
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
    ],
    { cwd },
  );
  await exec(
    "git",
    [
      "-c",
      "user.name=Fixture",
      "-c",
      "user.email=fixture@example.test",
      "-c",
      "core.hooksPath=/dev/null",
      "commit",
      "--quiet",
      "-m",
      "base",
    ],
    { cwd },
  );
  await fixture.write(patch, patchContent(3));
  await exec("git", ["add", patch], { cwd });
  await fixture.write(patch, patchContent(2));

  const result = await runRule({
    fixture,
    rule: pnpmLockfileIsCurrentRule,
    staged: true,
    process: { exec: (options) => process.exec({ ...options, env }) },
  });
  assert.equal(result.diagnostics.length, 1);
  assertDiagnostic(result.diagnostics[0], {
    ruleId: "pnpm/lockfile-is-current",
    path: "pnpm-lock.yaml",
    message: /differs from the file generated by pnpm/,
  });
});

test("nested workspaces retain relative inputs and changed scans select the owning workspace", async (t) => {
  const fixture = await createPnpmFixture({
    "frontend/pnpm-workspace.yaml": 'packages: ["packages/*"]\n',
    "frontend/pnpm-lock.yaml": "lockfileVersion: '10.0'\n",
    "frontend/packages/ui/package.json": '{"name":"ui"}\n',
    "frontend/package-lock.json": "{}\n",
    "config/shared.json": "{}\n",
    "dist/ignored/pnpm-workspace.yaml": "{}\n",
    "dist/ignored/package-lock.json": "{}\n",
  });
  t.after(() => fixture.cleanup());
  const changed = await runRule({
    fixture,
    rule: pnpmLockfileIsCurrentRule,
    mode: "changed",
    changes: [
      { status: "modified", path: "frontend/packages/ui/package.json" },
    ],
    process: {
      async exec({ cwd }) {
        assert.equal(
          await readFile(join(cwd, "packages/ui/package.json"), "utf8"),
          '{"name":"ui"}\n',
        );
        assert.equal(
          await readFile(join(cwd, "../config/shared.json"), "utf8"),
          "{}\n",
        );
        await writeFile(join(cwd, "pnpm-lock.yaml"), "changed\n");
        return { exitCode: 0, stdout: "", stderr: "" };
      },
    },
  });
  assert.deepEqual(
    changed.diagnostics.map(({ path }) => path),
    ["frontend/pnpm-lock.yaml"],
  );
  assert.equal(
    await fixture.read("frontend/pnpm-lock.yaml"),
    "lockfileVersion: '10.0'\n",
  );
  const competing = await runRule({
    fixture,
    rule: noNpmLockWithPnpmRule,
    mode: "full",
  });
  assert.deepEqual(
    competing.diagnostics.map(({ path }) => path),
    ["frontend/package-lock.json"],
  );
});

const noOpProcess: ProcessProvider = {
  async exec() {
    return { exitCode: 0, stdout: "", stderr: "" };
  },
};

function createPnpmFixture(files: Record<string, string> = {}) {
  return createFixture({
    "package.json": JSON.stringify({ name: "fixture", private: true }, null, 2),
    "pnpm-workspace.yaml": 'packages:\n  - "packages/*"\n',
    "pnpm-lock.yaml": "lockfileVersion: '10.0'\n",
    "packages/app/package.json": JSON.stringify(
      { name: "app", version: "0.0.0" },
      null,
      2,
    ),
    ...files,
  });
}

test("pnpm validation materializes index manifests and lockfiles rather than unstaged corrections", async (t) => {
  const fixture = await createPnpmFixture();
  t.after(() => fixture.cleanup());
  const exec = promisify(execFile);
  await exec("git", ["init", "--quiet"], { cwd: fixture.root });
  await exec("git", ["add", "."], { cwd: fixture.root });
  await fixture.write("packages/app/package.json", '{"name":"unstaged"}');
  let inspected = false;
  const result = await runRule({
    fixture,
    rule: pnpmLockfileIsCurrentRule,
    staged: true,
    process: {
      async exec(options) {
        const manifest = JSON.parse(
          await readFile(
            join(options.cwd, "packages/app/package.json"),
            "utf8",
          ),
        );
        assert.equal(manifest.name, "app");
        inspected = true;
        return { exitCode: 0, stdout: "", stderr: "" };
      },
    },
  });
  assert.equal(inspected, true);
  assert.deepEqual(result.diagnostics, []);
});

test("real pnpm detects staged workspace dependency drift without rewriting the worktree lockfile", async (t) => {
  const app = "packages/app/package.json";
  const lockfile = "pnpm-lock.yaml";
  const scenario = (dependencies = {}) =>
    JSON.stringify({ name: "app", version: "1.0.0", dependencies });
  const fixture = await createFixture({
    "package.json": '{"name":"fixture","private":true}',
    "pnpm-workspace.yaml": 'packages: ["packages/*"]\n',
    [app]: scenario(),
    "packages/library/package.json": '{"name":"library","version":"1.0.0"}',
  });
  t.after(() => fixture.cleanup());
  const exec = promisify(execFile);
  const cwd = fixture.root;
  const git = (...args: string[]) => exec("git", args, { cwd });
  await exec(
    "pnpm",
    ["install", "--lockfile-only", "--ignore-scripts", "--offline"],
    { cwd },
  );
  const originalLockfile = await fixture.read(lockfile);
  await git("init", "--quiet");
  await fixture.write(app, scenario({ library: "workspace:*" }));
  await git("add", ".");
  await fixture.write(app, scenario());

  const staged = await runRule({
    fixture,
    rule: pnpmLockfileIsCurrentRule,
    staged: true,
  });
  assert.equal(staged.diagnostics.length, 1);
  assertDiagnostic(staged.diagnostics[0], {
    path: lockfile,
    message: /differs from the file generated/,
  });
  const full = await runRule({
    fixture,
    rule: pnpmLockfileIsCurrentRule,
    mode: "full",
  });
  assert.deepEqual(full.diagnostics, []);
  assert.equal(await fixture.read(lockfile), originalLockfile);
});

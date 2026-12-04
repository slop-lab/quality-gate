// @ts-check
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createFixture } from "@slop-lab/qg-rule-test-utils";

test("prerelease archive bytes ignore input file modes and umask", {
  skip: process.platform === "win32",
}, async (t) => {
  const fixture = await createFixture({
    "source/scripts/pack-internal.mjs": readFileSync(
      new URL("./pack-internal.mjs", import.meta.url),
      "utf8",
    ),
    "source/scripts/workspace-packages.mjs": readFileSync(
      new URL("./workspace-packages.mjs", import.meta.url),
      "utf8",
    ),
    "source/packages/cli/package.json": JSON.stringify({
      name: "@slop-lab/qg",
      version: "0.1.0",
      main: "./dist/index.mjs",
      module: "./dist/index.mjs",
      types: "./dist/index.d.mts",
      bin: { qg: "dist/index.mjs" },
    }),
    "source/packages/cli/dist/index.mjs": "#!/usr/bin/env node\n",
    "source/packages/cli/dist/index.d.mts": "export {};\n",
    "source/packages/cli/README.md": "# QG\n",
    "source/packages/cli/LICENSE": "MIT\n",
  });
  t.after(() => fixture.cleanup());
  const cwd = fixture.path("source");
  /** @param {string[]} args */
  const git = (args) => execFileSync("git", args, { cwd, encoding: "utf8" });
  git(["init", "--quiet"]);
  git(["add", "--force", "--", "."]);
  git([
    "-c",
    "user.name=QG",
    "-c",
    "user.email=qg@example.invalid",
    "commit",
    "--quiet",
    "--no-gpg-sign",
    "-m",
    "Fixture",
  ]);
  const sha = git(["rev-parse", "HEAD"]).trim();
  const archive = `slop-lab-qg-0.1.0-pre${sha.slice(0, 12)}.tgz`;
  const bytes = [0o022, 0o077].map((mask) => {
    const out = fixture.path(`out-${mask}`);
    mkdirSync(out);
    chmodSync(join(cwd, "packages/cli/dist/index.d.mts"), 0o666 & ~mask);
    const previous = process.umask(mask);
    try {
      execFileSync(process.execPath, ["scripts/pack-internal.mjs", sha, out], {
        cwd,
      });
    } finally {
      process.umask(previous);
    }
    return readFileSync(join(out, archive));
  });
  assert.deepEqual(bytes[0], bytes[1]);
});

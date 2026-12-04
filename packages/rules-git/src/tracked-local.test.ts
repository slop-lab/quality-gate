import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { promisify } from "node:util";
import { createFixture, runRule } from "@slop-lab/qg-rule-test-utils";
import { noTrackedLocalFilesRule } from "./tracked-local.js";

test("reports only Git-tracked paths inside .local directories, not files named .local", async (t) => {
  const fixture = await createFixture({
    ".gitignore": ".local/\n",
    ".local/ignored.txt": "",
    ".local/tracked.txt": "",
    "apps/app/.local/state.txt": "",
    "apps/plain/.local": "ordinary file",
    "apps/plain/.local-backup/state.txt": "",
  });
  t.after(() => fixture.cleanup());
  const exec = promisify(execFile);
  const git = (...args: string[]) => exec("git", args, { cwd: fixture.root });
  await git("init", "--quiet");
  await git("add", ".");
  await git(
    "add",
    "--force",
    ".local/tracked.txt",
    "apps/app/.local/state.txt",
  );

  const run = () => runRule({ fixture, rule: noTrackedLocalFilesRule });
  assert.deepEqual(
    (await run()).diagnostics.map(({ path }) => path),
    [".local/tracked.txt", "apps/app/.local/state.txt"],
  );
  await git("rm", "--quiet", "--cached", ".local/tracked.txt");
  assert.deepEqual(
    (await run()).diagnostics.map(({ path }) => path),
    ["apps/app/.local/state.txt"],
  );
});

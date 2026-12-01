// @ts-check
import { execFileSync } from "node:child_process";
import {
  constants,
  copyFileSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const sha = process.env.DIM_NPM_SOURCE_SHA;
const output = process.env.DIM_NPM_OUT;
const mirror = process.env.DIM_NPM_BUILD_MIRROR;
if (!sha || !/^[0-9a-f]{40}$/.test(sha) || !output || !mirror) {
  throw new Error(
    "Set DIM_NPM_SOURCE_SHA, DIM_NPM_OUT and DIM_NPM_BUILD_MIRROR",
  );
}
const destination = realpathSync(output);
if (readdirSync(destination).length) {
  throw new Error("DIM_NPM_OUT must be an empty directory");
}

// pnpm 11 does not read npm's registry variable. Both clients must use
// DIM's loopback mirror; the sandbox has no route to the public registry.
const env = {
  ...process.env,
  npm_config_registry: mirror,
  PNPM_CONFIG_REGISTRY: mirror,
  // Leave room for policy reads and closing connections on DIM's
  // 16-connection mirror socket during a cold install.
  PNPM_CONFIG_NETWORK_CONCURRENCY: "1",
};
const { packageManager } = JSON.parse(
  readFileSync(join(root, "package.json"), "utf8"),
);
for (const task of ["install", "build"]) {
  execFileSync(
    "npm",
    [
      "exec",
      "--yes",
      "--loglevel=error",
      `--package=${packageManager}`,
      "--",
      process.execPath,
      "scripts/run-task.mjs",
      task,
    ],
    { cwd: root, env, stdio: "inherit" },
  );
}

const stage = mkdtempSync(join(tmpdir(), "qg-dim-pack-"));
try {
  execFileSync(process.execPath, ["scripts/pack-internal.mjs", sha, stage], {
    cwd: root,
    stdio: "inherit",
  });
  // DIM accepts only regular archives, not the local packer's metadata files.
  for (const entry of readdirSync(stage, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".tgz")) {
      copyFileSync(
        join(stage, entry.name),
        join(destination, entry.name),
        constants.COPYFILE_EXCL,
      );
    }
  }
} finally {
  rmSync(stage, { recursive: true, force: true });
}

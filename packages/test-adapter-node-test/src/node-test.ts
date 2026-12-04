import { createHash, hash } from "node:crypto";
import { globSync } from "node:fs";
import { glob, readFile, realpath, stat } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { arch, env, execPath, platform, version } from "node:process";
import { fileURLToPath } from "node:url";
import type { CheckConfig, ProcessExecOptions } from "@slop-lab/qg-core";

const adapterPath = fileURLToPath(import.meta.url);
const reporter = new URL(
  `./node-test-reporter${extname(adapterPath)}`,
  import.meta.url,
);
const reporterPath = fileURLToPath(reporter);
const testOptions = ["--test", `--test-reporter=${reporter.href}`];

export type NodeTestCheckConfig = Extract<CheckConfig, { type: "node-test" }>;
/** Prepare an isolated Node test invocation; the caller owns execution and diagnostics. */
export function createNodeTestCommand(
  root: string,
  check: NodeTestCheckConfig,
): Pick<ProcessExecOptions, "command" | "args" | "env"> {
  const files = new Set<string>();
  for (const pattern of check.files) {
    const matches = globSync(pattern, { cwd: root });
    if (!matches.length) throw new Error(`No test files matched: ${pattern}`);
    for (const match of matches) files.add(resolve(root, match));
  }
  return {
    command: execPath,
    args: testOptions.concat([...files].sort()),
    env: {
      NODE_TEST_CONTEXT: undefined,
      // Fixture repositories must not inherit the committing repository's paths.
      GIT_DIR: undefined,
      GIT_INDEX_FILE: undefined,
      GIT_WORK_TREE: undefined,
    },
  };
}

/** Fingerprint the working-tree inputs that the check author has declared. */
export async function getCacheKey(
  root: string,
  check: NodeTestCheckConfig,
  invocation: ProcessExecOptions,
): Promise<string | undefined> {
  if (!check.cacheInputs) return undefined;

  const required = new Set([
    ...invocation.args.slice(testOptions.length),
    adapterPath,
    reporterPath,
  ]);
  const files = new Set(required);
  for (const pattern of check.cacheInputs) {
    let matched = false;
    for await (const match of glob(pattern, { cwd: root })) {
      matched = true;
      files.add(resolve(root, match));
    }
    if (!matched) return undefined;
  }

  const digest = createHash("sha256");
  digest.update(
    JSON.stringify([
      "qg-node-test-v1",
      resolve(root),
      resolve(invocation.cwd ?? root),
      invocation.command,
      invocation.args,
      invocation.timeoutMs,
      check.cacheInputs,
      version,
      platform,
      arch,
    ]),
  );
  for (const name of Object.keys(env).sort()) {
    if (name !== "NODE_TEST_CONTEXT")
      digest.update(JSON.stringify([name, env[name]]));
  }
  for (const path of [...files].sort()) {
    const target = await realpath(path);
    const info = await stat(target);
    if (info.isDirectory() && !required.has(path)) {
      digest.update(JSON.stringify([path, target, info.mode]));
      continue;
    }
    if (!info.isFile()) return undefined;
    digest.update(JSON.stringify([path, target, info.mode, info.size]));
    digest.update(hash("sha256", await readFile(target), "buffer"));
  }
  return digest.digest("hex");
}

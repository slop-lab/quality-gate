// @ts-check
// cspell:words EINTEGRITY ELIFECYCLE ERESOLVE ETARGET EUSAGE
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  constants,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
// Never forward child output, exception messages, paths, or registry URLs.
const npmCode =
  /^(?:npm (?:ERR!|error) code )(E401|E403|E404|E429|E500|E502|E503|E504|EAI_AGAIN|EACCES|ECONNREFUSED|ECONNRESET|EINTEGRITY|ELIFECYCLE|ENOENT|ENOSPC|ENOTFOUND|EPERM|ERESOLVE|ETARGET|ETIMEDOUT|EUSAGE)$/m;
const pnpmCode =
  /^\s*(ERR_PNPM_(?:FETCH_(?:401|403|404|429|500|502|503|504)|META_FETCH_FAIL|TARBALL_INTEGRITY|OUTDATED_LOCKFILE|LOCKFILE_MISSING_DEPENDENCY|NO_OFFLINE_TARBALL|NO_MATCHING_VERSION|UNEXPECTED(?:_VIRTUAL)?_STORE|UNEXPECTED_PKG_CONTENT_IN_STORE|RECURSIVE_EXEC_FIRST_FAIL|IGNORED_BUILDS))(?=\s|$)/m;
const systemCode =
  /^(?:EACCES|EAGAIN|ECONNREFUSED|ECONNRESET|EFBIG|ENOENT|ENOSPC|EPERM|EROFS|ETIMEDOUT|ENOBUFS|SIGKILL|SIGTERM|SIGXFSZ)$/;

/** @param {unknown} value */
function safeSystemCode(value) {
  return typeof value === "string" && systemCode.test(value)
    ? value
    : "UNKNOWN";
}

class RecipeFailure extends Error {
  /** @param {string} code @param {string} [npm] */
  constructor(code, npm) {
    super();
    this.code = code;
    this.npm = npm;
  }
}

let step = "setup";
/** @param {string} executable @param {string[]} args @param {NodeJS.ProcessEnv} env */
function run(executable, args, env) {
  const result = spawnSync(executable, args, {
    cwd: root,
    env,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status === 0 && !result.error) return;
  const logs = stripVTControlCharacters(
    `${result.stderr ?? ""}\n${result.stdout ?? ""}`,
  );
  const npm = npmCode.exec(logs)?.[1];
  const pnpm = pnpmCode.exec(logs)?.[1];
  const spawnCode =
    result.error && "code" in result.error ? result.error.code : result.signal;
  throw new RecipeFailure(pnpm ?? npm ?? safeSystemCode(spawnCode), npm);
}

try {
  const sha = process.env.DIM_NPM_SOURCE_SHA;
  const output = process.env.DIM_NPM_OUT;
  const mirror = process.env.DIM_NPM_BUILD_MIRROR;
  if (!sha || !/^[0-9a-f]{40}$/.test(sha) || !output || !mirror)
    throw new RecipeFailure("INVALID_INPUTS");
  const destination = realpathSync(output);
  if (readdirSync(destination).length)
    throw new RecipeFailure("OUTPUT_NOT_EMPTY");

  // npm and pnpm 11 read different registry variables. The sandbox has no
  // public route. Leave room on DIM's 16-connection mirror during cold installs.
  const env = {
    ...process.env,
    npm_config_registry: mirror,
    PNPM_CONFIG_REGISTRY: mirror,
    PNPM_CONFIG_NETWORK_CONCURRENCY: "1",
  };
  const { packageManager } = JSON.parse(
    readFileSync(join(root, "package.json"), "utf8"),
  );
  const { version, sha256 } = JSON.parse(
    readFileSync(join(root, ".dim/pnpm-toolchain.json"), "utf8"),
  );
  if (
    typeof version !== "string" ||
    !/^\d+\.\d+\.\d+$/.test(version) ||
    packageManager !== `pnpm@${version}` ||
    typeof sha256 !== "string" ||
    !/^[0-9a-f]{64}$/.test(sha256)
  ) {
    throw new RecipeFailure("INVALID_TOOLCHAIN_PIN");
  }

  const scratch = mkdtempSync(join(tmpdir(), "qg-dim-pack-"));
  try {
    step = "bootstrap";
    const filename = `pnpm-${version}.tgz`;
    const archive = join(scratch, filename);
    const registry = mirror.endsWith("/") ? mirror : `${mirror}/`;
    // Avoid fetching full registry metadata just to resolve an exact pin.
    run(
      "npm",
      [
        "pack",
        "--ignore-scripts",
        "--loglevel=error",
        `--pack-destination=${scratch}`,
        new URL(`pnpm/-/${filename}`, registry).href,
      ],
      env,
    );
    if (
      createHash("sha256").update(readFileSync(archive)).digest("hex") !==
      sha256
    )
      throw new RecipeFailure("EINTEGRITY");
    const tool = join(scratch, "pnpm");
    mkdirSync(tool);
    run("tar", ["-xzf", archive, "-C", tool, "--strip-components=1"], env);
    const bin = join(tool, "bin");
    chmodSync(join(bin, "pnpm.cjs"), 0o755);
    symlinkSync("pnpm.cjs", join(bin, "pnpm"));
    const toolEnv = { ...env, PATH: [bin, process.env.PATH].join(delimiter) };
    for (const task of ["install", "build"]) {
      step = task;
      run(process.execPath, ["scripts/run-task.mjs", task], toolEnv);
    }

    step = "pack";
    const stage = join(scratch, "archives");
    mkdirSync(stage);
    run(process.execPath, ["scripts/pack-internal.mjs", sha, stage], env);
    step = "output";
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
    rmSync(scratch, { recursive: true, force: true });
  }
} catch (error) {
  // Current DIM retains only its allowlisted legacy npm code lines.
  if (error instanceof RecipeFailure && error.npm)
    console.error(`npm error code ${error.npm}`);
  const code =
    error instanceof RecipeFailure
      ? error.code
      : safeSystemCode(
          error && typeof error === "object" && "code" in error
            ? error.code
            : undefined,
        );
  console.error(`QG_PRERELEASE_FAILED stage=${step} code=${code}`);
  process.exitCode = 1;
}

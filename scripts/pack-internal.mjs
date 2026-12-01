// @ts-check
// cspell:words userconfig globalconfig
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  copyFileSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { findWorkspacePackages } from "./workspace-packages.mjs";

const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const [sha, output, ...extra] = process.argv.slice(2);
if (
  !sha ||
  !/^[0-9a-f]{40}$/.test(sha) ||
  !output ||
  extra.length > 0 ||
  (output.startsWith("-") && output !== "--plan")
) {
  console.error(
    "Usage: node scripts/pack-internal.mjs <full-reviewed-sha> <empty-output-directory|--plan>",
  );
  process.exit(1);
}

/** @param {string[]} args */
function git(args) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    env: { PATH: process.env.PATH },
  }).trim();
}

function verifyCheckout() {
  if (git(["rev-parse", "--verify", "HEAD"]) !== sha) {
    throw new Error("HEAD does not match the reviewed SHA");
  }
  if (git(["status", "--porcelain=v1", "--untracked-files=all"])) {
    throw new Error("Prerelease source checkout must be clean");
  }
}

verifyCheckout();
const suffix = `-pre${sha.slice(0, 12)}`;
const runtimeFields = [
  "dependencies",
  "optionalDependencies",
  "peerDependencies",
];
const dependencyFields = [...runtimeFields, "devDependencies"];
const packages = findWorkspacePackages(join(root, "packages")).map((dir) => {
  const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  const base = String(manifest.version);
  if (
    manifest.private ||
    !/^@slop-lab\/qg(?:-[a-z0-9-]+)?$/.test(manifest.name) ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(base)
  ) {
    throw new Error(`Unexpected release package: ${dir}`);
  }
  const version = `${base}${suffix}`;
  const filename = `${manifest.name.slice(1).replace("/", "-")}-${version}.tgz`;
  return { dir, manifest, version, filename };
});
const byName = new Map(packages.map((pkg) => [pkg.manifest.name, pkg]));
if (byName.size !== packages.length) throw new Error("Duplicate package name");

for (const { manifest, version } of packages) {
  manifest.version = version;
  manifest.gitHead = sha;
  manifest.publishConfig = {
    access: "restricted",
    registry: "https://npm-prerelease.invalid/",
  };
  // Build lifecycles belong to the source checkout, not to these archives.
  delete manifest.scripts;
  for (const field of dependencyFields) {
    for (const name of Object.keys(manifest[field] ?? {})) {
      if (!name.startsWith("@slop-lab/")) continue;
      const target = byName.get(name);
      if (!target) throw new Error(`Unplanned dependency ${name}`);
      manifest[field][name] = target.version;
    }
  }
}

/** @param {typeof packages[number]} pkg */
function runtimeDependencies(pkg) {
  return Object.assign(
    {},
    ...runtimeFields.map((field) => pkg.manifest[field]),
  );
}

// Order by consumer dependencies, not by build-only dependencies.
const ordered = [];
const pending = new Set(packages);
while (pending.size > 0) {
  const next = [...pending].find((pkg) =>
    Object.keys(runtimeDependencies(pkg)).every((name) => {
      const target = byName.get(name);
      return !target || !pending.has(target);
    }),
  );
  if (!next) throw new Error("Cycle in prerelease runtime dependencies");
  ordered.push(next);
  pending.delete(next);
}
const plan = ordered.map(({ manifest, version, filename }) => ({
  name: manifest.name,
  version,
  gitHead: manifest.gitHead,
  filename,
  ...Object.fromEntries(
    dependencyFields
      .filter((field) => manifest[field])
      .map((field) => [field, manifest[field]]),
  ),
}));

/** @param {typeof packages[number]} pkg @param {string} stage */
function pack(pkg, stage) {
  const { dir, manifest, version, filename } = pkg;
  const cwd = join(stage, "package");
  mkdirSync(join(cwd, "dist"), { recursive: true });
  const built = join(dir, "dist");
  if (!lstatSync(built, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(
      `Missing build output for ${manifest.name}; run just release-check first`,
    );
  }
  const files = ["LICENSE", "README.md"];
  for (const entry of readdirSync(built)) {
    if (/^[\w-]+\.(?:mjs|d\.mts)(?:\.map)?$/.test(entry)) {
      files.push(`dist/${entry}`);
    }
  }
  for (const path of [
    manifest.main,
    manifest.module,
    manifest.types,
    ...Object.values(manifest.exports ?? {}),
    ...Object.values(manifest.bin ?? {}),
  ]) {
    if (typeof path !== "string")
      throw new Error(`Unexpected entry for ${manifest.name}`);
    const entry = path.replace(/^\.\//, "");
    if (entry !== "package.json" && !files.includes(entry)) {
      throw new Error(`Missing packaged entry for ${manifest.name}: ${path}`);
    }
  }
  const bins = new Set(
    Object.values(manifest.bin ?? {}).map((path) => path.replace(/^\.\//, "")),
  );
  for (const file of files) {
    const source = join(dir, file);
    if (!lstatSync(source).isFile())
      throw new Error(`Not a regular file: ${source}`);
    const target = join(cwd, file);
    copyFileSync(source, target);
    // npm pack preserves source permission bits, even with a fixed timestamp.
    chmodSync(target, bins.has(file) ? 0o755 : 0o644);
  }
  writeFileSync(
    join(cwd, "package.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  chmodSync(join(cwd, "package.json"), 0o644);
  const expected = [...files, "package.json"].sort();
  const args = [
    "pack",
    "--json",
    "--offline",
    "--ignore-scripts",
    `--userconfig=${join(stage, "user.npmrc")}`,
    `--globalconfig=${join(stage, "global.npmrc")}`,
    `--cache=${join(stage, "cache")}`,
    `--pack-destination=${stage}`,
  ];
  /** @param {string[]} flags */
  function preview(flags) {
    const [result] = JSON.parse(
      execFileSync("npm", [...args, ...flags], {
        cwd,
        encoding: "utf8",
        env: {
          PATH: process.env.PATH,
          npm_config_registry: "http://127.0.0.1:9/",
        },
      }),
    );
    if (
      result.name !== manifest.name ||
      result.version !== version ||
      result.filename !== filename ||
      JSON.stringify(
        result.files
          .map(/** @param {{ path: string }} file */ (file) => file.path)
          .sort(),
      ) !== JSON.stringify(expected)
    ) {
      throw new Error(`Unexpected npm pack contents for ${manifest.name}`);
    }
    return result;
  }
  const dryRun = preview(["--dry-run"]);
  const archive = preview([]);
  if (dryRun.integrity !== archive.integrity) {
    throw new Error(`Pack differs from dry run for ${manifest.name}`);
  }
  rmSync(cwd, { recursive: true });
  return archive;
}

if (output === "--plan") {
  console.log(JSON.stringify(plan, null, 2));
} else {
  const destination = realpathSync(output);
  const path = relative(root, destination);
  if (
    (!isAbsolute(path) && path !== ".." && !path.startsWith(`..${sep}`)) ||
    readdirSync(destination).length
  ) {
    throw new Error("Output must be an empty directory outside the checkout");
  }
  const stage = mkdtempSync(join(destination, ".stage-"));
  try {
    const archives = ordered.map((pkg) => pack(pkg, stage));
    verifyCheckout();
    for (const { filename } of plan) {
      renameSync(join(stage, filename), join(destination, filename));
    }
    writeFileSync(
      join(destination, "plan.json"),
      `${JSON.stringify(plan, null, 2)}\n`,
    );
    writeFileSync(
      join(destination, "pack.json"),
      `${JSON.stringify(archives, null, 2)}\n`,
    );
    console.log(
      `Packed and checked ${archives.length} internal archives in ${destination}`,
    );
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}

// @ts-check
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const cli = "@slop-lab/qg";
const runtimeFields = /** @type {const} */ ([
  "dependencies",
  "optionalDependencies",
  "peerDependencies",
]);
const rootFields = [...runtimeFields, "devDependencies"];

/** @typedef {{ name: string, version: string, gitHead: string, filename: string, integrity?: string, dependencies?: Record<string, string>, optionalDependencies?: Record<string, string>, peerDependencies?: Record<string, string> }} Archive */

/** @param {string} file */
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
/** @param {string} file @param {unknown} data */
const writeJson = (file, data) =>
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
/** @param {string} name */
const isQG = (name) => /^@slop-lab\/qg(?:-[a-z0-9-]+)?$/.test(name);

/** @param {Archive[]} plan @param {string} sha @param {string[]} providers */
function closure(plan, sha, providers) {
  if (!/^[0-9a-f]{40}$/.test(sha))
    throw new Error("Expected a full source SHA");
  const byName = new Map(plan.map((pkg) => [pkg.name, pkg]));
  if (byName.size !== plan.length) throw new Error("Duplicate package in plan");
  const suffix = `-pre${sha.slice(0, 12)}`;
  const selected = new Set();
  /** @param {string} name @param {string} [pin] */
  function visit(name, pin) {
    const pkg = byName.get(name);
    if (
      !isQG(name) ||
      !pkg ||
      pkg.gitHead !== sha ||
      !/^\d+\.\d+\.\d+-pre[0-9a-f]{12}$/.test(pkg.version) ||
      !pkg.version.endsWith(suffix) ||
      pkg.filename !== `${name.slice(1).replace("/", "-")}-${pkg.version}.tgz`
    ) {
      throw new Error(`Missing or invalid archive plan entry: ${name}`);
    }
    if (pin !== undefined && pkg.version !== pin) {
      throw new Error(
        `Expected exact sibling pin ${name}@${pkg.version}, got ${pin}`,
      );
    }
    if (selected.has(name)) return;
    selected.add(name);
    for (const field of runtimeFields) {
      for (const [dependency, version] of Object.entries(pkg[field] ?? {})) {
        if (dependency.startsWith("@slop-lab/")) visit(dependency, version);
      }
    }
  }
  for (const name of [cli, ...providers]) visit(name);
  return plan.filter(({ name }) => selected.has(name));
}

/** @param {string} dir @param {Archive} pkg */
function verifyBytes(dir, { filename, integrity }) {
  const actual = createHash("sha512")
    .update(readFileSync(join(dir, filename)))
    .digest("base64");
  if (integrity !== `sha512-${actual}`) {
    throw new Error(`Archive integrity mismatch: ${filename}`);
  }
}

const [mode, dir, source, sha, ...providers] = process.argv.slice(2);
if (
  !dir ||
  !/^(?:[\w.-]+\/)*[\w.-]+$/.test(dir) ||
  dir.split("/").some((segment) => segment === "." || segment === "..") ||
  !(mode === "prepare" ? source && sha : mode === "verify" && !source)
) {
  throw new Error(
    "From the consumer npm root: pack-internal-install.mjs prepare <relative-vendor-dir> <pack-output-dir> <source-sha> [provider-package ...]\n" +
      "                        pack-internal-install.mjs verify <relative-vendor-dir>",
  );
}
const provenanceFile = join(dir, "provenance.json");
const manifest = readJson("package.json");
/** @param {Archive} pkg */
const spec = (pkg) => `file:${dir}/${pkg.filename}`;

if (mode === "prepare" && source && sha) {
  /** @type {Archive[]} */
  const plan = readJson(join(source, "plan.json"));
  /** @type {Archive[]} */
  const packed = readJson(join(source, "pack.json"));
  const packages = closure(plan, sha, providers).map((pkg) => {
    const entry = packed.find(({ filename }) => filename === pkg.filename);
    if (entry?.name !== pkg.name || entry.version !== pkg.version) {
      throw new Error(`Missing matching pack metadata: ${pkg.filename}`);
    }
    const archive = { ...pkg, integrity: entry.integrity };
    verifyBytes(source, archive);
    return archive;
  });
  mkdirSync(dir, { recursive: true });
  for (const pkg of packages) {
    copyFileSync(join(source, pkg.filename), join(dir, pkg.filename));
  }
  for (const field of rootFields) {
    for (const name of Object.keys(manifest[field] ?? {})) {
      if (isQG(name)) delete manifest[field][name];
    }
  }
  manifest.devDependencies ??= {};
  for (const pkg of packages) manifest.devDependencies[pkg.name] = spec(pkg);
  writeJson(provenanceFile, { gitHead: sha, providers, packages });
  writeJson("package.json", manifest);
} else {
  /** @type {{ gitHead: string, providers: string[], packages: Archive[] }} */
  const provenance = readJson(provenanceFile);
  const packages = closure(
    provenance.packages,
    provenance.gitHead,
    provenance.providers,
  );
  if (packages.length !== provenance.packages.length) {
    throw new Error(
      "Provenance contains packages outside the requested closure",
    );
  }
  const lock = readJson("package-lock.json");
  if (!lock.packages?.[""])
    throw new Error("Expected an npm lockfile with packages");
  const expected = new Set(packages.map(({ name }) => `node_modules/${name}`));
  const expectedNames = new Set(packages.map(({ name }) => name));
  for (const root of [manifest, lock.packages[""]]) {
    for (const field of rootFields) {
      for (const name of Object.keys(root[field] ?? {}).filter(isQG)) {
        if (field !== "devDependencies" || !expectedNames.has(name)) {
          throw new Error(`Unexpected root QG pin: ${field}.${name}`);
        }
      }
    }
  }
  for (const pkg of packages) {
    verifyBytes(dir, pkg);
    const path = `node_modules/${pkg.name}`;
    const entry = lock.packages[path];
    if (
      manifest.devDependencies?.[pkg.name] !== spec(pkg) ||
      lock.packages[""].devDependencies?.[pkg.name] !== spec(pkg) ||
      entry?.version !== pkg.version ||
      entry.resolved !== spec(pkg) ||
      entry.integrity !== pkg.integrity ||
      entry.link
    ) {
      throw new Error(`Expected exact local lock entry for ${pkg.name}`);
    }
  }
  for (const path of Object.keys(lock.packages)) {
    const name = path.split("node_modules/").at(-1) ?? "";
    if (isQG(name) && !expected.has(path)) {
      throw new Error(`Unexpected QG lock entry: ${path}`);
    }
  }
  console.log(
    `Verified ${packages.length} local QG archives from ${provenance.gitHead}`,
  );
}

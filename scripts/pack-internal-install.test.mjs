// @ts-check
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const helper = fileURLToPath(
  new URL("./pack-internal-install.mjs", import.meta.url),
);
const vendor = "vendor/quality-gate";
const cli = "@slop-lab/qg";
const core = `${cli}-core`;
const js = `${cli}-rules-js`;

/** @param {string} path */
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
/** @param {string} path @param {unknown} value */
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value));

/** @param {import('node:test').TestContext} t @param {string} [directory] */
function consumer(t, directory = vendor) {
  const cwd = mkdtempSync(join(tmpdir(), "qg-local-install-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  /** @param {string} bin @param {string[]} args @param {{status?: number, env?: NodeJS.ProcessEnv}} [options] */
  function run(bin, args, { status = 0, env } = {}) {
    const result = spawnSync(bin, args, { cwd, env, encoding: "utf8" });
    if (result.error) throw result.error;
    assert.equal(
      result.status,
      status,
      `${bin}: ${result.stderr}\n${result.stdout}`,
    );
    return result;
  }
  writeJson(join(cwd, "package.json"), {
    name: "qg-local-smoke",
    private: true,
  });
  return {
    cwd,
    run,
    /** @param {...string} args */
    prepare: (...args) =>
      run(process.execPath, [helper, "prepare", directory, ...args]),
    /** @param {number} [status] */
    verify: (status) =>
      run(process.execPath, [helper, "verify", directory], { status }),
  };
}

test("refresh follows exact runtime pins, drops stale root pins and verifies bytes and lock", (t) => {
  const { cwd, prepare, verify } = consumer(t);
  const sha = "a".repeat(40);
  const version = `0.1.0-pre${sha.slice(0, 12)}`;
  const source = join(cwd, "pack");
  const peer = `${cli}-peer`;
  const stale = `${cli}-stale`;
  mkdirSync(source);
  const plan = [
    { name: core, peerDependencies: { [peer]: version } },
    { name: peer },
    { name: js, optionalDependencies: { [core]: version } },
    { name: cli, devDependencies: { [stale]: version } },
    { name: stale },
  ].map((pkg) => ({
    ...pkg,
    version,
    gitHead: sha,
    filename: `slop-lab-${pkg.name.split("/")[1]}-${version}.tgz`,
  }));
  const packed = plan.map((pkg) => {
    writeFileSync(join(source, pkg.filename), pkg.name);
    return {
      ...pkg,
      integrity: `sha512-${createHash("sha512").update(pkg.name).digest("base64")}`,
    };
  });
  writeJson(join(source, "plan.json"), plan);
  writeJson(join(source, "pack.json"), packed);
  const manifestPath = join(cwd, "package.json");
  const original = {
    name: "consumer",
    dependencies: { [stale]: "0.1.0", [cli]: "0.1.0", yaml: "2.9.1" },
    devDependencies: { typescript: "5.9.3" },
  };
  writeJson(manifestPath, original);
  prepare(source, sha, js);
  const manifest = readJson(manifestPath);
  assert.deepEqual(manifest.dependencies, { yaml: "2.9.1" });
  assert.deepEqual(
    Object.keys(manifest.devDependencies).sort(),
    ["typescript", cli, core, js, peer].sort(),
  );
  assert.equal(manifest.devDependencies.typescript, "5.9.3");
  const provenance = readJson(join(cwd, vendor, "provenance.json"));
  assert.equal(provenance.gitHead, sha);
  assert.deepEqual(provenance.packages, packed.slice(0, 4));
  const entries = Object.fromEntries(
    packed.slice(0, 4).map((pkg) => [
      `node_modules/${pkg.name}`,
      {
        version: pkg.version,
        resolved: `file:${vendor}/${pkg.filename}`,
        integrity: pkg.integrity,
      },
    ]),
  );
  const lockPath = join(cwd, "package-lock.json");
  const saveLock = () =>
    writeJson(lockPath, { packages: { "": manifest, ...entries } });
  saveLock();
  verify();
  const cliEntry = entries[`node_modules/${cli}`];
  const resolved = cliEntry.resolved;
  cliEntry.resolved = "https://registry.invalid/qg.tgz";
  saveLock();
  assert.match(verify(1).stderr, /Expected exact local lock entry/);
  cliEntry.resolved = resolved;
  const nested = `node_modules/other/node_modules/${core}`;
  entries[nested] = cliEntry;
  saveLock();
  assert.match(verify(1).stderr, /Unexpected QG lock entry/);
  delete entries[nested];
  saveLock();
  writeFileSync(join(cwd, vendor, packed[0].filename), "wrong bytes");
  assert.match(verify(1).stderr, /Archive integrity mismatch/);
});

const source = process.env.QG_LOCAL_ARCHIVES;
const registry = process.env.QG_DEPENDENCY_CACHE;
for (const profile of [
  {
    name: "setup-c",
    rules: ["docs/valid-reference"],
    count: 6,
  },
  {
    name: "router4u",
    preset: "js",
    modules: [`${cli}-rules-akb`],
    rules: ["akb/spec-documents"],
    count: 8,
  },
  {
    name: "plaitformer",
    preset: "js",
    modules: [`${cli}-rules-akb`],
    rules: ["akb/spec-documents"],
    count: 8,
    dependencies: {
      "@slop-lab/part": "0.1.0",
      "@slop-lab/part-plugins": "0.1.0",
    },
  },
  {
    name: "wikai",
    directory: ".dim/quality-gate",
    preset: "js-test-fixtures",
    modules: [`${cli}-rules-biome`, `${cli}-rules-prettier`],
    rules: [
      "external/biome",
      "external/prettier",
      "test/no-directory-fixture-copy",
    ],
    count: 10,
  },
]) {
  test(`real local archives pass ${profile.name} smoke`, {
    skip: !source && "set QG_LOCAL_ARCHIVES to pack output",
  }, (t) => {
    assert.ok(
      source && registry,
      "Set QG_LOCAL_ARCHIVES and QG_DEPENDENCY_CACHE",
    );
    const directory = profile.directory ?? vendor;
    const { cwd, run, prepare, verify } = consumer(t, directory);
    if (profile.dependencies) {
      const manifest = join(cwd, "package.json");
      writeJson(manifest, {
        ...readJson(manifest),
        dependencies: profile.dependencies,
      });
    }
    const { gitHead } = readJson(join(source, "plan.json"))[0];
    const providers = profile.preset ? [js, ...profile.modules] : [];
    prepare(resolve(source), gitHead, ...providers);
    const provenance = readJson(join(cwd, directory, "provenance.json"));
    assert.equal(provenance.packages.length, profile.count);
    /** @param {string} cache @param {string[]} args */
    const npm = (cache, args) =>
      run(
        "npm",
        [
          ...args,
          "--include=dev",
          "--ignore-scripts",
          "--no-audit",
          "--no-fund",
          `--registry=${registry}`,
          "--fetch-retries=0",
          `--cache=${join(cwd, cache)}`,
          `--userconfig=${join(cwd, "user.npmrc")}`,
          `--globalconfig=${join(cwd, "global.npmrc")}`,
        ],
        {
          env: {
            ...process.env,
            "npm_config_@slop-lab:registry": profile.dependencies
              ? undefined
              : "http://127.0.0.1:9/",
          },
        },
      );
    npm("lock-cache", ["install", "--package-lock-only"]);
    verify();
    npm("install-cache", ["ci"]);
    npm("install-cache", ["ls", "--all"]);
    for (const [name, version] of Object.entries(profile.dependencies ?? {})) {
      for (const manifest of [
        readJson(join(cwd, "package-lock.json")).packages[
          `node_modules/${name}`
        ],
        readJson(join(cwd, "node_modules", name, "package.json")),
      ]) {
        assert.equal(manifest.version, version, name);
      }
    }
    for (const pkg of provenance.packages) {
      const installed = readJson(
        join(cwd, "node_modules", pkg.name, "package.json"),
      );
      assert.equal(installed.version, pkg.version);
      assert.equal(installed.gitHead, gitHead);
    }

    run("git", ["init", "--quiet"]);
    writeFileSync(join(cwd, ".gitattributes"), "* text=auto eol=lf\n");
    writeJson(join(cwd, ".qg.yaml"), {
      ...(profile.preset ? { presets: [profile.preset] } : {}),
      ...(profile.modules ? { ruleModules: profile.modules } : {}),
      hooks: { preCommit: { installation: "off" } },
      rules: {
        "docs/valid-reference": {
          severity: "error",
          options: { referenceStyle: "markdown-links" },
        },
      },
    });
    const pkgDir = join(cwd, "node_modules", cli);
    const entry = join(pkgDir, readJson(join(pkgDir, "package.json")).bin.qg);
    const catalog = JSON.parse(
      run(process.execPath, [entry, "rules", "--format", "json"]).stdout,
    );
    for (const id of profile.rules) {
      assert.ok(
        catalog.some(
          /** @param {{ id: string }} rule */ (rule) => rule.id === id,
        ),
        id,
      );
    }
    const samples = [
      { text: "# Smoke\n\n[Broken](missing.md)\n", status: 1 },
      { text: "# Smoke\n", status: 0 },
    ];
    for (const { text, status } of samples) {
      writeFileSync(join(cwd, "README.md"), text);
      run("git", ["add", "--", ".gitattributes", ".qg.yaml", "README.md"]);
      const result = run(
        process.execPath,
        [entry, "check", "--staged", "--rules-only", "--format", "json"],
        { status },
      );
      /** @type {{ diagnostics: { severity: string, ruleId: string }[] }} */
      const { diagnostics } = JSON.parse(result.stdout);
      assert.deepEqual(
        diagnostics.filter((d) => d.severity === "error").map((d) => d.ruleId),
        status ? ["docs/valid-reference"] : [],
      );
    }
  });
}

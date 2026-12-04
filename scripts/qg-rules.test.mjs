// @ts-check
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRulesFromProvider } from "@slop-lab/qg-core";
import { createFixture, runRule } from "@slop-lab/qg-rule-test-utils";
import { ruleProvider } from "./qg-rules.mjs";

const [rule] = await createRulesFromProvider(ruleProvider);
const release = {
  version: "0.1.2",
  license: "MIT",
  engines: { node: ">=24.0.0" },
};
const manifest = {
  ...release,
  name: "@slop-lab/qg-core",
  publishConfig: { access: "public" },
  files: ["dist/*.mjs", "dist/*.mjs.map", "dist/*.d.mts", "dist/*.d.mts.map"],
  exports: { ".": "./dist/index.mjs", "./package.json": "./package.json" },
  repository: {
    type: "git",
    url: "git+https://github.com/slop-lab/quality-gate.git",
    directory: "packages/core",
  },
};
const rulesFiles = {
  ...manifest,
  name: "@slop-lab/qg-rules-files",
  repository: { ...manifest.repository, directory: "packages/rules-files" },
};

/** @param {Record<string, unknown>} changes */
function files(changes = {}) {
  return {
    "package.json": JSON.stringify(release),
    "packages/core/package.json": JSON.stringify({ ...manifest, ...changes }),
  };
}

test("repository provider accepts a public manifest with aligned release metadata", async (t) => {
  const fixture = await createFixture(files());
  t.after(() => fixture.cleanup());
  assert.deepEqual(
    (await runRule({ fixture, rule, severity: "error" })).diagnostics,
    [],
  );
});

test("repository provider rejects an older exact internal dependency version", async (t) => {
  const fixture = await createFixture({
    ...files({ dependencies: { "@slop-lab/qg-rules-files": "0.1.0" } }),
    "packages/rules-files/package.json": JSON.stringify(rulesFiles),
  });
  t.after(() => fixture.cleanup());
  const { diagnostics } = await runRule({ fixture, rule, severity: "error" });
  assert.match(
    diagnostics[0]?.message ?? "",
    /must match the workspace version/,
  );
});

test("repository provider reports manifest mismatches and unpublished dependency protocols", async (t) => {
  const fixture = await createFixture({
    ...files({
      name: "@slop-lab/qg-other",
      dependencies: {
        "@slop-lab/qg-rules-files": "workspace:*",
        alias: "npm:@this-project/internal@1.0.0",
      },
    }),
    "packages/rules-files/package.json": JSON.stringify(rulesFiles),
  });
  t.after(() => fixture.cleanup());
  const result = await runRule({ fixture, rule, severity: "error" });
  const message = result.diagnostics[0]?.message ?? "";
  assert.match(message, /name must be @slop-lab\/qg-core/);
  assert.match(message, /npm-publishable version/);
  assert.match(message, /must use an exact semantic version/);
  assert.match(message, /must not reference a private workspace/);
});

test("a non-string internal dependency version is rejected even when its workspace manifest exists", async (t) => {
  const name = "@slop-lab/qg-rules-files";
  const fixture = await createFixture({
    ...files({ optionalDependencies: { [name]: null } }),
    "packages/rules-files/package.json": JSON.stringify(rulesFiles),
  });
  t.after(() => fixture.cleanup());
  const { diagnostics } = await runRule({ fixture, rule, severity: "error" });
  assert.equal(diagnostics.length, 1);
  assert.equal(diagnostics[0]?.path, "packages/core/package.json");
  assert.match(
    diagnostics[0]?.message ?? "",
    /optionalDependencies\..* must use an exact semantic version/,
  );
});

test("a root metadata change rechecks unchanged workspace manifests", async (t) => {
  const fixture = await createFixture(files());
  t.after(() => fixture.cleanup());
  await fixture.write(
    "package.json",
    JSON.stringify({ ...release, license: "UNLICENSED" }),
  );
  const result = await runRule({
    fixture,
    rule,
    severity: "error",
    changes: [{ status: "modified", path: "package.json" }],
    mode: "changed",
  });
  assert.equal(result.diagnostics[0]?.path, "packages/core/package.json");
  assert.match(result.diagnostics[0]?.message ?? "", /UNLICENSED/);
});

test("a dependency manifest change rechecks unchanged dependent manifests", async (t) => {
  const fixture = await createFixture({
    ...files({ dependencies: { "@slop-lab/qg-rules-files": "0.1.2" } }),
    "packages/rules-files/package.json": JSON.stringify(rulesFiles),
  });
  t.after(() => fixture.cleanup());
  await fixture.write(
    "packages/rules-files/package.json",
    JSON.stringify({ ...rulesFiles, version: "0.1.1" }),
  );
  const result = await runRule({
    fixture,
    rule,
    severity: "error",
    changes: [
      { status: "modified", path: "packages/rules-files/package.json" },
    ],
    mode: "changed",
  });
  assert.equal(result.diagnostics[0]?.path, "packages/core/package.json");
  assert.match(
    result.diagnostics[0]?.message ?? "",
    /must match the workspace version/,
  );
});

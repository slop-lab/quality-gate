// @ts-check
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRulesFromProvider } from "@slop-lab/qg-core";
import { createFixture, runRule } from "@slop-lab/qg-rule-testing";
import { ruleProvider } from "./qg-rules.mjs";

const [rule] = await createRulesFromProvider(ruleProvider);
const release = {
  version: "0.1.0",
  license: "MIT",
  engines: { node: ">=24.0.0" },
};
const manifest = {
  ...release,
  version: "0.1.1",
  name: "@slop-lab/qg-core",
  publishConfig: { access: "public" },
};

/** @param {Record<string, unknown>} changes */
function files(changes = {}) {
  return {
    "package.json": JSON.stringify(release),
    "packages/core/package.json": JSON.stringify({ ...manifest, ...changes }),
  };
}

test("repository provider accepts independently versioned public packages", async (t) => {
  const fixture = await createFixture(files());
  t.after(() => fixture.cleanup());
  assert.deepEqual(
    (await runRule({ fixture, rule, severity: "error" })).diagnostics,
    [],
  );
});

test("repository provider accepts an older exact internal dependency version", async (t) => {
  const fixture = await createFixture({
    ...files({ dependencies: { "@slop-lab/qg-rules-files": "0.1.0" } }),
    "packages/rules-files/package.json": JSON.stringify({
      ...manifest,
      name: "@slop-lab/qg-rules-files",
      version: "0.1.1",
    }),
  });
  t.after(() => fixture.cleanup());
  assert.deepEqual(
    (await runRule({ fixture, rule, severity: "error" })).diagnostics,
    [],
  );
});

test("repository provider reports manifest mismatches and unpublished dependency protocols", async (t) => {
  const fixture = await createFixture({
    ...files({
      name: "@slop-lab/qg-other",
      dependencies: { "@slop-lab/qg-rules-files": "workspace:*" },
    }),
    "packages/rules-files/package.json": JSON.stringify({
      ...manifest,
      name: "@slop-lab/qg-rules-files",
      version: "0.1.1",
    }),
  });
  t.after(() => fixture.cleanup());
  const result = await runRule({ fixture, rule, severity: "error" });
  const message = result.diagnostics[0]?.message ?? "";
  assert.match(message, /name must be @slop-lab\/qg-core/);
  assert.match(message, /npm-publishable version/);
  assert.match(message, /must use an exact semantic version/);
});

test("a non-string internal dependency version is rejected even when its workspace manifest exists", async (t) => {
  const name = "@slop-lab/qg-rules-files";
  const fixture = await createFixture({
    ...files({ optionalDependencies: { [name]: null } }),
    "packages/rules-files/package.json": JSON.stringify({ ...manifest, name }),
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
    ...files({ dependencies: { "@slop-lab/qg-rules-files": "^0.1.0" } }),
    "packages/rules-files/package.json": JSON.stringify({
      ...manifest,
      name: "@slop-lab/qg-rules-files",
      version: "0.1.0",
    }),
  });
  t.after(() => fixture.cleanup());
  await fixture.write(
    "packages/rules-files/package.json",
    JSON.stringify({
      ...manifest,
      name: "@slop-lab/qg-rules-files",
      version: "0.1.1",
    }),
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
  assert.match(result.diagnostics[0]?.message ?? "", /exact semantic version/);
});

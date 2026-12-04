// @ts-check
// cspell:words EINTEGRITY
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { test } from "node:test";
import { promisify } from "node:util";
import { createFixture } from "@slop-lab/qg-rule-test-utils";

const exec = promisify(execFile);
const archiveName = "pnpm-11.10.0.tgz";

test("DIM recipe emits only safe failure summaries and cleans failed packs", {
  skip: process.platform === "win32",
}, async (t) => {
  const fixture = await createFixture({
    "scripts/pack-dim-prerelease.mjs": readFileSync(
      new URL("./pack-dim-prerelease.mjs", import.meta.url),
      "utf8",
    ),
    "package.json": JSON.stringify({ packageManager: "pnpm@11.10.0" }),
    "package/package.json": JSON.stringify({
      name: "pnpm",
      version: "11.10.0",
    }),
    "package/bin/pnpm.cjs": `#!/usr/bin/env node
if (process.env.SCENARIO === "install" && process.argv[2] === "install") {
  console.error("ERR_PNPM_FETCH_503 GET http://private.invalid/token");
  console.error("npm error code UNKNOWN_TOKEN");
  process.exitCode = 1;
}
if (process.env.SCENARIO === "build" && process.argv[2] === "build") {
  console.error("private compiler output");
  process.exitCode = 1;
}
`,
    "scripts/run-task.mjs": `import { spawnSync } from "node:child_process";
process.exitCode = spawnSync("pnpm", process.argv.slice(2), { stdio: "inherit" }).status ?? 1;
`,
    ".dim/.keep": "",
    "scripts/pack-internal.mjs": "throw new Error('private pack output');",
  });
  t.after(() => fixture.cleanup());
  const archive = fixture.path(archiveName);
  execFileSync("tar", ["-czf", archive, "package"], { cwd: fixture.path(".") });
  const bytes = readFileSync(archive);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const pin = fixture.path(".dim/pnpm-toolchain.json");
  const mirror = createServer((request, response) => {
    if (request.url !== `/pnpm/-/${archiveName}`) {
      response.writeHead(503).end();
      return;
    }
    response.writeHead(200).end(bytes);
  });
  mirror.listen(0, "127.0.0.1");
  t.after(() => mirror.close());
  await once(mirror, "listening");
  const address = mirror.address();
  assert.ok(address && typeof address !== "string");
  mkdirSync(fixture.path("out"));
  mkdirSync(fixture.path("tmp"));
  for (const [scenario, expected] of [
    ["integrity", "QG_PRERELEASE_FAILED stage=bootstrap code=EINTEGRITY\n"],
    ["install", "QG_PRERELEASE_FAILED stage=install code=ERR_PNPM_FETCH_503\n"],
    ["build", "QG_PRERELEASE_FAILED stage=build code=UNKNOWN\n"],
    ["pack", "QG_PRERELEASE_FAILED stage=pack code=UNKNOWN\n"],
  ]) {
    writeFileSync(
      pin,
      JSON.stringify({
        version: "11.10.0",
        sha256: scenario === "integrity" ? "a".repeat(64) : sha256,
      }),
    );
    await assert.rejects(
      exec(
        process.execPath,
        [fixture.path("scripts/pack-dim-prerelease.mjs")],
        {
          env: {
            ...process.env,
            SCENARIO: scenario,
            DIM_NPM_BUILD_MIRROR: `http://127.0.0.1:${address.port}`,
            DIM_NPM_SOURCE_SHA: "a".repeat(40),
            DIM_NPM_OUT: fixture.path("out"),
            TMPDIR: fixture.path("tmp"),
            npm_config_cache: fixture.path("cache"),
            npm_config_userconfig: fixture.path("user.npmrc"),
            npm_config_globalconfig: fixture.path("global.npmrc"),
            npm_config_fetch_retries: "0",
          },
        },
      ),
      { code: 1, stderr: expected, stdout: "" },
    );
    const remaining = readdirSync(fixture.path("tmp"));
    assert.equal(
      remaining.some((name) => name.startsWith("qg-dim-pack-")),
      false,
    );
  }
});

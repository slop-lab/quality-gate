import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { promisify } from "node:util";
import { type QualityGateConfig, runQualityGate } from "@slop-lab/qg-core";
import { createFixture, runRule } from "@slop-lab/qg-rule-test-utils";
import { maxBytesRule, maxLineLengthRule, maxLinesRule } from "./limits.js";

test("file limit rules report bytes, line length, and line count", async (t) => {
  const fixture = await createFixture({
    "src/large.txt": "123456\nsecond\nthird",
  });
  t.after(() => fixture.cleanup());

  for (const rule of [maxBytesRule, maxLineLengthRule, maxLinesRule]) {
    const result = await runQualityGate({
      root: fixture.root,
      mode: "full",
      rules: [rule],
      fs: fixture.fs,
      config: { rules: { [rule.metadata.id]: ["error", { limit: 2 }] } },
    });
    assert.equal(result.diagnostics.length > 0, true, rule.metadata.id);
    assert.equal(result.diagnostics[0]?.ruleId, rule.metadata.id);
  }
});

test("a full scan measures UTF-8 bytes separately from line characters at their default limits", async (t) => {
  const fixture = await createFixture({
    "at-byte-limit.txt": `${"é".repeat(499_999)}\n\n`,
    "over-byte-limit.txt": `${"é".repeat(500_000)}\n`,
    "line-boundary.txt": `${"é".repeat(500)}\r\n${"é".repeat(501)}\r\n`,
  });
  t.after(() => fixture.cleanup());
  const result = await runQualityGate({
    root: fixture.root,
    mode: "full",
    rules: [maxBytesRule, maxLineLengthRule],
    config: {
      rules: {
        "files/max-line-length": [
          "error",
          { ignoredPaths: ["*-byte-limit.txt"] },
        ],
      },
    },
  });
  assert.deepEqual(
    result.diagnostics.map(({ ruleId, path, line }) => [ruleId, path, line]),
    [
      ["files/max-bytes", "over-byte-limit.txt", undefined],
      ["files/max-line-length", "line-boundary.txt", 2],
    ],
  );
});

test("line limits skip a NUL at byte 8000 but not at byte 8001; byte limits check both", async (t) => {
  const fixture = await createFixture({
    "inside.txt": `${"x".repeat(7_999)}\0\nend`,
    "outside.txt": `${"x".repeat(8_000)}\0\nend`,
  });
  t.after(() => fixture.cleanup());
  for (const [rule, limit, paths] of [
    [maxBytesRule, 8_000, ["inside.txt", "outside.txt"]],
    [maxLineLengthRule, 500, ["outside.txt"]],
    [maxLinesRule, 1, ["outside.txt"]],
  ] as const) {
    const result = await runRule({
      fixture,
      rule,
      mode: "full",
      severity: "error",
      options: { limit },
    });
    assert.deepEqual(
      result.diagnostics.map(({ path }) => path),
      paths,
    );
  }
});

test("lockfiles are ignored by default and custom paths can be ignored", async (t) => {
  const fixture = await createFixture({
    "package-lock.json": "x".repeat(20),
    "generated/data.json": "x".repeat(20),
  });
  t.after(() => fixture.cleanup());

  const result = await runQualityGate({
    root: fixture.root,
    mode: "full",
    rules: [maxBytesRule],
    fs: fixture.fs,
    config: {
      rules: {
        "files/max-bytes": [
          "error",
          { limit: 5, ignoredPaths: ["**/package-lock.json", "generated/**"] },
        ],
      },
    },
  });
  assert.deepEqual(result.diagnostics, []);
});

test("folder override can change a limit or disable a rule", async (t) => {
  const fixture = await createFixture({
    "src/index.ts": "123456",
    "generated/a.ts": "123456",
    "vendor/a.ts": "123456",
  });
  t.after(() => fixture.cleanup());

  const result = await runQualityGate({
    root: fixture.root,
    mode: "full",
    rules: [maxLineLengthRule],
    fs: fixture.fs,
    config: {
      rules: { "files/max-line-length": ["error", { limit: 5 }] },
      overrides: [
        {
          files: ["generated/**"],
          rules: { "files/max-line-length": ["warning", { limit: 10 }] },
        },
        { files: ["vendor/**"], rules: { "files/max-line-length": "off" } },
      ],
    },
  });
  assert.deepEqual(
    result.diagnostics.map((item) => item.path),
    ["src/index.ts"],
  );
});

test("changed scans inspect only changed files", async (t) => {
  const fixture = await createFixture({ "a.txt": "123456", "b.txt": "123456" });
  t.after(() => fixture.cleanup());
  const result = await runRule({
    fixture,
    rule: maxLineLengthRule,
    mode: "changed",
    changes: [{ status: "modified", path: "a.txt" }],
  });
  assert.deepEqual(result.diagnostics, []);
});

for (const mode of ["full", "changed"] as const) {
  test(`line count boundaries emit one diagnostic at the right severity in ${mode} scans`, async (t) => {
    const fixture = await createFixture(
      Object.fromEntries(
        [0, 500, 501, 1000, 1001].map((count) => [
          `${count}.txt`,
          "x\n".repeat(count),
        ]),
      ),
    );
    t.after(() => fixture.cleanup());
    const result = await runQualityGate({
      root: fixture.root,
      mode,
      rules: [maxLinesRule],
      changedProvider: fixture.changedProvider(
        [0, 500, 501, 1000, 1001].map((count) => ({
          status: "added",
          path: `${count}.txt`,
        })),
      ),
    });
    assert.deepEqual(
      result.diagnostics.map((item) => [item.path, item.severity]),
      [
        ["1000.txt", "warning"],
        ["1001.txt", "error"],
        ["501.txt", "warning"],
      ],
    );
  });
}

test("line thresholds handle CRLF, final newlines, severity caps, and path overrides", async (t) => {
  const fixture = await createFixture({
    "warning.txt": "x\r\n".repeat(501),
    "error.txt": "x\n".repeat(1001).trimEnd(),
    "override.txt": "x\n".repeat(1001),
  });
  t.after(() => fixture.cleanup());
  const result = await runQualityGate({
    root: fixture.root,
    mode: "full",
    rules: [maxLinesRule],
    config: {
      rules: { "files/max-lines": "warning" },
      overrides: [
        {
          files: ["override.txt"],
          rules: {
            "files/max-lines": ["error", { limit: 2000, warningLimit: 1500 }],
          },
        },
      ],
    },
  });
  assert.deepEqual(
    result.diagnostics.map((item) => [item.path, item.severity]),
    [
      ["error.txt", "warning"],
      ["warning.txt", "warning"],
    ],
  );
});

test("artifact classification exempts lockfiles across file limits and can be overridden per rule", async (t) => {
  const fixture = await createFixture({
    "package-lock.json": "x".repeat(30),
    "api/client.ts": "x".repeat(30),
    "source.ts": "x".repeat(30),
  });
  t.after(() => fixture.cleanup());
  const config: QualityGateConfig = {
    artifacts: { generated: { include: ["api/**"] } },
    rules: {
      "files/max-bytes": ["error", { limit: 2 }],
      "files/max-line-length": ["error", { limit: 2 }],
      "files/max-lines": ["error", { limit: 2 }],
    },
  };
  const result = await runQualityGate({
    root: fixture.root,
    mode: "full",
    rules: [maxBytesRule, maxLineLengthRule],
    config,
  });
  assert.deepEqual(
    result.diagnostics.map((item) => item.path),
    ["source.ts", "source.ts"],
  );
  const included = await runQualityGate({
    root: fixture.root,
    mode: "full",
    rules: [maxBytesRule],
    config: {
      ...config,
      overrides: [
        {
          files: ["package-lock.json"],
          rules: { "files/max-bytes": ["error", { includeGenerated: true }] },
        },
      ],
    },
  });
  assert.deepEqual(
    included.diagnostics.map((item) => item.path),
    ["package-lock.json", "source.ts"],
  );
});

test("full line limits exempt Cargo.lock at the root and in nested crates", async (t) => {
  const lockfile = `# This file is automatically @generated by Cargo.\nversion = 4\n${Array.from(
    { length: 250 },
    (_, i) => `\n[[package]]\nname = "dependency-${i}"\nversion = "1.0.0"\n`,
  ).join("")}`;
  const fixture = await createFixture({
    "Cargo.lock": lockfile,
    "crates/example/Cargo.lock": lockfile,
    "crates/example/Cargo.lock.txt": lockfile,
  });
  t.after(() => fixture.cleanup());
  const scan = (includeGenerated = false) =>
    runQualityGate({
      root: fixture.root,
      mode: "full",
      rules: [maxLinesRule],
      config: { rules: { "files/max-lines": ["error", { includeGenerated }] } },
    });
  assert.deepEqual(
    (await scan()).diagnostics.map(({ path, severity }) => [path, severity]),
    [["crates/example/Cargo.lock.txt", "error"]],
  );
  assert.deepEqual(
    (await scan(true)).diagnostics.map(({ path }) => path),
    [
      "Cargo.lock",
      "crates/example/Cargo.lock",
      "crates/example/Cargo.lock.txt",
    ],
  );
});

test("outside Git, full file limits still traverse directories named by .gitignore", async (t) => {
  const fixture = await createFixture({
    ".gitignore": "/build/\n",
    "build/generated.bin": "x".repeat(1_000_001),
  });
  t.after(() => fixture.cleanup());
  const result = await runQualityGate({
    root: fixture.root,
    mode: "full",
    rules: [maxBytesRule],
    config: { rules: { "files/max-bytes": "error" } },
  });
  assert.deepEqual(
    result.diagnostics.map(({ path }) => path),
    ["build/generated.bin"],
  );
});

test("staged line thresholds inspect index contents and generated inputs stay exempt", async (t) => {
  const fixture = await createFixture({
    "source.txt": "x\n".repeat(1001),
    "package-lock.json": "x\n".repeat(2000),
  });
  t.after(() => fixture.cleanup());
  const exec = promisify(execFile);
  await exec("git", ["init", "--quiet"], { cwd: fixture.root });
  await exec("git", ["add", "."], { cwd: fixture.root });
  await fixture.write("source.txt", "short\n");
  const result = await runQualityGate({
    root: fixture.root,
    staged: true,
    rules: [maxLinesRule],
  });
  assert.deepEqual(
    result.diagnostics.map((item) => [item.path, item.severity]),
    [["source.txt", "error"]],
  );
});

test("line length reports every violation in a large file in source order", async (t) => {
  const count = 150_000;
  const fixture = await createFixture({ "large.txt": "xx\n".repeat(count) });
  t.after(() => fixture.cleanup());
  const { diagnostics } = await runRule({
    fixture,
    rule: maxLineLengthRule,
    options: { limit: 1 },
  });
  assert.equal(diagnostics.length, count);
  assert.ok(
    diagnostics.every(
      (item, index) => item.line === index + 1 && item.column === 2,
    ),
  );
});

test("Markdown exceptions recognize real tables and URL destinations, not prose or code tables", async (t) => {
  const url = `https://example.test/${"path".repeat(20)}`;
  const wide = "long text ".repeat(10).trim();
  const fixture = await createFixture({
    "guide.md": `| Heading | Value |\n| --- | --- |\n| key | ${wide} |\n\n[Guide](${url})\n\n${wide} ${url}\n\n\`\`\`md\n| Heading | Value |\n| --- | --- |\n| key | ${wide} |\n\`\`\`\n`,
    "guide.txt": url,
  });
  t.after(() => fixture.cleanup());
  const scan = async (markdownExceptions: boolean) =>
    (
      await runRule({
        fixture,
        rule: maxLineLengthRule,
        options: { limit: 35, markdownExceptions },
      })
    ).diagnostics.map(({ path, line }) => [path, line]);
  assert.deepEqual(await scan(true), [
    ["guide.md", 7],
    ["guide.md", 12],
    ["guide.txt", 1],
  ]);
  assert.deepEqual(await scan(false), [
    ["guide.md", 3],
    ["guide.md", 5],
    ["guide.md", 7],
    ["guide.md", 12],
    ["guide.txt", 1],
  ]);
});

test("pinned line baselines reject growth, new files, and duplicated or edited long lines", async (t) => {
  const fixture = await createFixture({
    "legacy.txt": "overlong\nx\ny\n",
    "reduced.txt": "overlong\nx\ny\n",
    "clean.txt": "one\ntwo\n",
  });
  t.after(() => fixture.cleanup());
  const exec = promisify(execFile);
  const git = (...args: string[]) => exec("git", args, { cwd: fixture.root });
  await git("init", "--quiet");
  await git("add", ".");
  await git(
    "-c",
    "user.name=QG",
    "-c",
    "user.email=qg@example.test",
    "-c",
    "commit.gpgSign=false",
    "commit",
    "--no-verify",
    "-qm",
    "Baseline",
  );
  const baselineCommit = (await git("rev-parse", "HEAD")).stdout.trim();
  await fixture.write("legacy.txt", "overlong\nnew-long\noverlong\ny\n");
  await fixture.write("reduced.txt", "x\noverlong\n");
  await fixture.write("clean.txt", "one\ntwo\nx\n");
  await fixture.write("new.txt", "overlong\nx\ny\n");
  await git("add", ".");
  await fixture.write("legacy.txt", "now fine\n");
  const config: QualityGateConfig = {
    rules: {
      "files/max-lines": [
        "error",
        { limit: 3, warningLimit: 2, baselineCommit },
      ],
      "files/max-line-length": ["error", { limit: 6, baselineCommit }],
    },
  };
  const result = await runQualityGate({
    root: fixture.root,
    staged: true,
    mode: "changed",
    config,
    rules: [maxLinesRule, maxLineLengthRule],
  });
  assert.deepEqual(
    result.diagnostics.map(({ path, line, severity }) => [
      path,
      line,
      severity,
    ]),
    [
      ["clean.txt", undefined, "warning"],
      ["legacy.txt", undefined, "error"],
      ["new.txt", undefined, "warning"],
      ["legacy.txt", 2, "error"],
      ["legacy.txt", 3, "error"],
      ["new.txt", 1, "error"],
    ],
  );
  await assert.rejects(
    runRule({
      fixture,
      rule: maxLinesRule,
      options: { limit: 1, baselineCommit: "0".repeat(40) },
    }),
    /Cannot read baselineCommit from local Git objects/,
  );
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { runQualityGate } from "@slop-lab/qg-core";
import { createFixture } from "@slop-lab/qg-rule-test-utils";
import { createStdinRule, validateStdinArgs } from "./index.js";

test("custom stdin protocols run without any built-in tool registration", async (t) => {
  const fixture = await createFixture({ "input.txt": "invalid\n" });
  t.after(() => fixture.cleanup());
  const rule = createStdinRule({
    id: "project/text-validator",
    name: "Text validator",
    description: "Project text policy",
    packageName: "project-text-validator",
    binaryName: "project-text-validator",
    files: ["**/*.txt"],
    defaultOptions: {
      command: process.execPath,
      commandArgs: [
        "-e",
        "if(process.argv.includes('--version')) console.log('1.0.0'); else {process.stdin.setEncoding('utf8'); let text=''; process.stdin.on('data',chunk=>text+=chunk); process.stdin.on('end',()=>{if(text.includes('invalid')) {console.error('rejected text'); process.exitCode=1;}});}",
      ],
      cache: false,
    },
    validateOptions(options) {
      validateStdinArgs("project/text-validator", options.args ?? []);
    },
    args: (_path, options) => ["--", ...(options.args ?? [])],
    diagnostics(path, _options, _input, result) {
      if (result.exitCode > 1) throw new Error(result.stderr);
      return result.exitCode === 0
        ? []
        : [
            {
              ruleId: "project/text-validator",
              severity: "error",
              scope: "file",
              path,
              message: result.stderr.trim(),
            },
          ];
    },
  });
  const run = () =>
    runQualityGate({
      root: fixture.root,
      mode: "full",
      rules: [rule],
      config: { rules: { "project/text-validator": "error" } },
    });
  assert.equal((await run()).diagnostics[0]?.message, "rejected text");
  await fixture.write("input.txt", "valid\n");
  assert.deepEqual((await run()).diagnostics, []);
});

test("a missing custom tool gives installation guidance and works once installed locally", async (t) => {
  const fixture = await createFixture({ "input.txt": "text" });
  t.after(() => fixture.cleanup());
  const rule = createStdinRule({
    id: "project/missing",
    name: "Missing",
    description: "Missing command",
    packageName: "project-validator",
    binaryName: "project-validator",
    files: ["**/*.txt"],
    fallbackCommand: fixture.path("missing-tool"),
    validateOptions: () => undefined,
    args: () => [],
    diagnostics(path, _options, _input, result) {
      assert.equal(result.exitCode, 0);
      return [
        {
          ruleId: "project/missing",
          severity: "error",
          scope: "file",
          path,
          message: result.stdout,
        },
      ];
    },
  });
  const run = () =>
    runQualityGate({
      root: fixture.root,
      mode: "full",
      rules: [rule],
      config: { rules: { "project/missing": "error" } },
    });
  await assert.rejects(run(), /Install project-validator locally/);

  const installation = "node_modules/project-validator";
  await fixture.write(
    `${installation}/package.json`,
    '{"bin":{"project-validator":"tool.cjs"}}',
  );
  await fixture.write(
    `${installation}/tool.cjs`,
    `
if (process.argv.includes('--version')) process.stdout.write('1.0.0');
else process.stdout.write(require('node:fs').readFileSync(0, 'utf8').toUpperCase());
`,
  );
  assert.deepEqual(
    (await run()).diagnostics.map(({ path, message }) => [path, message]),
    [["input.txt", "TEXT"]],
  );
});

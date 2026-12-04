# @slop-lab/qg-run-checks

Run QG command and test checks without the CLI. Requires Node.js 24 or later.

```sh
npm install --save-dev @slop-lab/qg-run-checks
```

```ts
import { runChecks, type CheckConfig } from "@slop-lab/qg-run-checks";

const checks: CheckConfig[] = [
  { name: "build", command: "node", args: ["scripts/build.mjs"] },
  { name: "tests", type: "node-test", files: ["test/**/*.test.mjs"] },
];
const diagnostics = await runChecks(process.cwd(), checks);
if (diagnostics.some((diagnostic) => diagnostic.severity === "error")) {
  process.exitCode = 1;
}
```

Install the adapter for each test type used by the project. Available packages
are `@slop-lab/qg-test-adapter-node-test`, `@slop-lab/qg-test-adapter-unittest`,
`@slop-lab/qg-test-adapter-jest`, `@slop-lab/qg-test-adapter-vitest`, and
`@slop-lab/qg-test-adapter-cargo`.

`runChecks(root, checks, processProvider?)` runs declarations in order and
returns diagnostics for failed checks. Commands receive arguments directly.
Failures retain output or execution errors in metadata. All checks support
`cwd` relative to the root, `timeoutMs` (default 120000), and a recovery
`message`. Pass `await collectCheckArtifacts(root, checks)` as
`generatedArtifacts` when also running the core rule engine.

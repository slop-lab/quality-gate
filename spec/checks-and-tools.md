<!-- akb-spec:format:v1 -->

# Checks and tool adapters

Review pending. Evidence and open questions are in [the review inventory](review-inventory.md).

<!-- akb-spec:v1:checks-configured-execution -->
## Configured check execution

Shared checks must run after rules on normal and pre-commit checks. `qg check --rules-only` must skip their execution. The check runner must execute configured commands in order in their resolved working directories, retain output or execution errors, and report each failure as an error under `checks/<name>` without stopping the remaining checks.
<!-- /akb-spec:v1:checks-configured-execution -->

<!-- akb-spec:v1:checks-adapter-resolution -->
## Test adapter resolution

A typed check must load its adapter from the check's working directory when selected. A missing adapter must fail with package installation guidance. An unselected adapter must not be required.
<!-- /akb-spec:v1:checks-adapter-resolution -->

<!-- akb-spec:v1:checks-node-test -->
## Node test check

A `node-test` check must expand and deduplicate configured test files and run them using the current Node runtime and the packaged reporter. It must reject a file selection with no matches and report failed tests with their useful output rather than printing successful test logs.
<!-- /akb-spec:v1:checks-node-test -->

<!-- akb-spec:v1:checks-node-cache -->
## Node test pass reuse

With `cacheInputs` configured, normal changed checks may reuse a successful Node test result when the fingerprint of the test and declared working-tree inputs is unchanged. A failed run must not create a cached pass. An unavailable cache must not prevent a test run. Pre-commit and full checks must not reuse this pass cache.
<!-- /akb-spec:v1:checks-node-cache -->

<!-- akb-spec:v1:checks-unittest -->
## Python unittest check

A `unittest` check must use Python unittest discovery, preserve assertion failure details, and report a suite that discovers no tests as a check error.
<!-- /akb-spec:v1:checks-unittest -->

<!-- akb-spec:v1:checks-jest -->
## Jest check

A `jest` check must resolve the project Jest executable and surface an assertion failure as a named check error containing test output.
<!-- /akb-spec:v1:checks-jest -->

<!-- akb-spec:v1:checks-vitest -->
## Vitest check

A `vitest` check must resolve the executable in its configured working directory, run in one-shot test mode, and surface assertion failures as named check errors.
<!-- /akb-spec:v1:checks-vitest -->

<!-- akb-spec:v1:checks-cargo -->
## Cargo check and build outputs

A `cargo` check must run Cargo tests in the check working directory. Cargo artifact discovery must account for the check directory, native Cargo configuration, and an explicit target override, and must register in-project output directories as generated inputs for the rule scan when generated defaults are enabled.
<!-- /akb-spec:v1:checks-cargo -->

<!-- akb-spec:v1:tools-read-only -->
## Snapshot input for external rules

Opt-in stdin tool rules must not discover or execute a tool while disabled. For an enabled staged check, the adapter must send index contents instead of an unstaged edit. It must reject mutating or protocol-changing arguments before launching the tool.
<!-- /akb-spec:v1:tools-read-only -->

<!-- akb-spec:v1:tools-prettier -->
## Prettier format check

The Prettier rule must check formatting through its read-only stdin protocol. It may reuse cached results but must invalidate them when source, relevant config, dependencies, tool version, or options change, and must not cache tool execution failures.
<!-- /akb-spec:v1:tools-prettier -->

<!-- akb-spec:v1:tools-biome -->
## Biome format check

The Biome rule must default to formatting snapshot text and comparing it with formatter output. It must reject unsupported stdin lint or check modes and treat a tool connection failure as an execution error, not a formatting pass or a cacheable result.
<!-- /akb-spec:v1:tools-biome -->

<!-- akb-spec:v1:tools-eslint -->
## ESLint result adaptation

The ESLint rule must retain native locations and rule IDs from JSON results and apply the configured severity cap. A nonzero warning-threshold exit must remain an error, and a malformed report must not silently pass.
<!-- /akb-spec:v1:tools-eslint -->

<!-- akb-spec:v1:tools-cspell -->
## CSpell rule

The standalone CSpell module must be opt-in, support both rule and provider interfaces, and check selected snapshot text with the applicable dictionary and configuration. It must report unknown words with their UTF-16 positions and reject invalid explicit config rather than treating it as a clean scan.
<!-- /akb-spec:v1:tools-cspell -->

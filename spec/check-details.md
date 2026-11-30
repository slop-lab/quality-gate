<!-- akb-spec:format:v1 -->

# Configured check details

Review pending. Evidence and decisions: [review inventory](review-inventory.md).

<!-- akb-spec:v1:checks-command-arguments -->
## Command argument parsing

A command check must take either `command` with an optional string `args` array, or `run`, but not both. `run` splits on whitespace outside single and double quotes, preserves quoted empty arguments, and rejects unclosed quotes and a blank executable. Quoting groups arguments only; execution must not perform shell expansion, redirection, or pipelines.
<!-- /akb-spec:v1:checks-command-arguments -->

<!-- akb-spec:v1:checks-type-fields -->
## Check type field validation

`node-test` requires a nonempty list of `files` patterns that are not blank and alone accepts `cacheInputs`. Neither `node-test` nor `unittest` accepts `run`, `command`, or `args`. `unittest` alone accepts `python`, `startDirectory`, `pattern`, and `topLevelDirectory`. Jest, Vitest, and Cargo accept string argument arrays but reject `run` and `command`. An unknown type must fail config loading.
<!-- /akb-spec:v1:checks-type-fields -->

<!-- akb-spec:v1:checks-default-invocation -->
## Check invocation defaults

A check without `cwd` must execute from the project root; an explicit `cwd` is resolved against that root. An omitted timeout must use 120,000 milliseconds per invocation. A command check without `args` must receive no arguments.
<!-- /akb-spec:v1:checks-default-invocation -->

<!-- akb-spec:v1:checks-failure-metadata -->
## Check failure metadata

An unsuccessful check must emit one repository-scope error named `checks/<name>`. The configured message replaces the fallback detail, not the check name or structured metadata. A nonzero exit retains command, arguments, exit code, stdout, and stderr; a preparation or execution exception retains its error text and any invocation already constructed.
<!-- /akb-spec:v1:checks-failure-metadata -->

<!-- akb-spec:v1:checks-node-file-selection -->
## Node test file selection

The Node adapter must expand each `files` glob from the check directory and reject any unmatched pattern even when another one matches. It must resolve, deduplicate, and sort absolute arguments, run the current Node executable with the bundled reporter, and remove `NODE_TEST_CONTEXT` from the child environment.
<!-- /akb-spec:v1:checks-node-file-selection -->

<!-- akb-spec:v1:checks-node-reporter -->
## Node reporter failure context

The Node reporter must retain at most the trailing 65,536 UTF-16 code units of stdout per file for failure context and forward stderr immediately. It must identify failures by name and available location, omit duplicate failing-parent entries and skipped or todo failures, and discard buffered stdout when that file is summarized. A failed run without individual failures must still display a failure summary.
<!-- /akb-spec:v1:checks-node-reporter -->

<!-- akb-spec:v1:checks-node-cache-fingerprint -->
## Node pass fingerprint inputs

The Node check pass key must include runtime version, platform, architecture, environment except `NODE_TEST_CONTEXT`, invocation and timeout, adapter and reporter bytes, selected test files, and declared inputs expanded from the project root. A declared glob with no match must disable reuse. File fingerprints must include resolved and original paths, mode, size, and content; a declared directory contributes only its identity and mode.
<!-- /akb-spec:v1:checks-node-cache-fingerprint -->

<!-- akb-spec:v1:checks-node-cache-publication -->
## Node pass publication

The check runner must publish a cache pass only when the command succeeds and the fingerprint recomputed after execution matches the pre-run value. Failure to read or save the cache must not turn a runnable suite into an error. A different fingerprint must cause execution even if a previous pass exists for the same name.
<!-- /akb-spec:v1:checks-node-cache-publication -->

<!-- akb-spec:v1:checks-cargo-target-discovery -->
## Cargo output discovery

Cargo output discovery must attempt offline metadata with a timeout no greater than 10 seconds, forwarding manifest and config settings from test arguments before `--`. An explicit `--target-dir` takes precedence over the metadata target; a reported build directory may contribute separately. After metadata failure it must fall back to that explicit target or the `target` directory beside the selected manifest.
<!-- /akb-spec:v1:checks-cargo-target-discovery -->

<!-- akb-spec:v1:checks-artifact-scope -->
## Check artifact scope

`collectCheckArtifacts` must ignore non-Cargo checks and emit sorted, deduplicated subtree globs only for usable paths strictly inside the project. It must omit paths containing `*`, `?`, or `:`. Adapter discovery failure must not fail collection; the selected test check reports its own execution error later.
<!-- /akb-spec:v1:checks-artifact-scope -->

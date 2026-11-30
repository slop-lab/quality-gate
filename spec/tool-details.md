<!-- akb-spec:format:v1 -->

# External tool details

Review pending. Evidence and decisions: [review inventory](review-inventory.md).

<!-- akb-spec:v1:stdin-invocation-resolution -->
## Stdin executable resolution

A stdin adapter must use the explicit command when supplied, otherwise use the selected local package binary through the current Node runtime, or use the configured fallback command when the package is absent. It must reject `.bat` and `.cmd` executables and check `--version` before sending file input. Version probe failures must identify the command and offer package or command configuration guidance.
<!-- /akb-spec:v1:stdin-invocation-resolution -->

<!-- akb-spec:v1:stdin-file-selection -->
## Stdin file selection

Stdin rules must process sorted selected existing files from the scan filesystem and use the resolved settings for each path. A changed scan must deduplicate destinations without checking deletions. Files excluded by path patterns, exact ignored directory components, or the generated policy must not cause tool discovery. The default execution timeout is 30,000 milliseconds; a configured timeout must be finite and positive.
<!-- /akb-spec:v1:stdin-file-selection -->

<!-- akb-spec:v1:stdin-result-cache -->
## Stdin result cache eligibility

The adapter must cache a result only after its diagnostics callback accepts the protocol output. Default caching must bind the result to executable, version, arguments, options, Node version, host environment, worktree fingerprint, explicit extra inputs, and snapshot text. `cache: false` must skip reads, fingerprints, and writes. Extra inputs are read from disk, not from the index.
<!-- /akb-spec:v1:stdin-result-cache -->

<!-- akb-spec:v1:biome-result-protocol -->
## Biome result classification

Biome format with exit 0 must compare stdout to the exact input text. Exit 1 can produce a formatting diagnostic only if stderr contains the recognized not-fixed message. Other nonzero exits and exit 1 without that message must fail execution with tool output. `useServer` requests an existing Biome server and does not start one.
<!-- /akb-spec:v1:biome-result-protocol -->

<!-- akb-spec:v1:eslint-exit-threshold -->
## ESLint exit threshold

For ESLint exit 0 or 1, parse the report array and map level 1 to warnings and higher levels to errors, ignoring levels below or equal to zero. If exit 1 produced no native error, add a file error for the failed exit threshold. An exit other than 0 or 1 must fail execution with tool output instead of being interpreted as a lint report.
<!-- /akb-spec:v1:eslint-exit-threshold -->

<!-- akb-spec:v1:cspell-binary-selection -->
## CSpell text eligibility

CSpell must skip snapshot files containing NUL or invalid UTF-8 rather than replacing malformed bytes and spelling the replacement text. An explicit `configFile` must resolve from the project root, otherwise project configuration is discovered. Explicit locale and config path cannot be blank. Suggestions are off by default.
<!-- /akb-spec:v1:cspell-binary-selection -->

<!-- akb-spec:v1:cspell-cache-refresh -->
## CSpell cache refresh

CSpell checks must serialize in one process and clear library file caches before each run so configuration and dictionary changes can affect later scans. An exception in one invocation must not block the next queued invocation. Distinct configuration and dictionary error messages must fail the current scan with the checked path.
<!-- /akb-spec:v1:cspell-cache-refresh -->

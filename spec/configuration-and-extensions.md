<!-- akb-spec:format:v1 -->

# Configuration and extensions

Review pending. Evidence and open questions are in [the review inventory](review-inventory.md).

<!-- akb-spec:v1:config-root-and-nested -->
## Root and nested configuration

Nested QG YAML configurations must inherit and override rules within their directory. Nested configs must reject `checks`, `hooks`, `scan`, `presets`, `ruleModules`, and `artifacts`; these are root-only settings.
<!-- /akb-spec:v1:config-root-and-nested -->

<!-- akb-spec:v1:config-path-overrides -->
## Rule settings and overrides

QG must resolve enablement, severity, options, and optional message for the matching path. A matching override can enable a default-disabled rule. A non-string diagnostic message must be rejected during config loading.
<!-- /akb-spec:v1:config-path-overrides -->

<!-- akb-spec:v1:config-presets -->
## Recommended rules and optional presets

The default recommendation set must be independent of optional JS and test packages. Explicit presets must load rules from project-installed packages and not register overlapping preset rules twice. A missing selected preset package must report installation guidance.
<!-- /akb-spec:v1:config-presets -->

<!-- akb-spec:v1:config-custom-modules -->
## Project rule module loading

Root `ruleModules` entries must resolve relative paths from the project root and accept absolute paths. Project packages must use import resolution first and retry with require resolution when the import entry is absent or unavailable through package exports. Module discovery executes project code; module load failure must identify the configured specifier.
<!-- /akb-spec:v1:config-custom-modules -->

<!-- akb-spec:v1:api-rule-provider -->
## Rule provider contract

Core must adapt providers into rules and expose existing rules as providers. An execution request must carry rule ID, root, mode, changed paths, staged selection, options, and severity separately from callable host services: filesystem, process, per-path configuration, cache, discovery, and artifacts.
<!-- /akb-spec:v1:api-rule-provider -->

<!-- akb-spec:v1:api-path-rules -->
## Custom path rule helper

In changed mode the path helper must check existing selected destinations once, in sorted order. If a configured shared input changes, it must reevaluate all selected files, with the same path filters as a full scan.
<!-- /akb-spec:v1:api-path-rules -->

<!-- akb-spec:v1:api-stdin-rule -->
## Custom stdin adapter contract

The stdin adapter must support a custom tool's command and result protocol without requiring built-in tool registration. A missing tool must report the package's configured installation guidance.
<!-- /akb-spec:v1:api-stdin-rule -->

<!-- akb-spec:v1:api-rule-fixtures -->
## Rule test fixtures

The rule testing package must support temporary fixtures, custom filesystem and process providers, reusable caches, and synthetic changes without Git. For staged tests in Git fixtures it must be able to use the real index. Directory fixture copies must exclude `node_modules` and `dist` by exact name, and fixture paths must stay inside the temporary project.
<!-- /akb-spec:v1:api-rule-fixtures -->

<!-- akb-spec:v1:api-diagnostic-assertions -->
## Diagnostic test assertions

The rule testing diagnostic assertion must support partial field matching and reusable regular expressions for messages. On mismatch it must report the expected and observed diagnostics.
<!-- /akb-spec:v1:api-diagnostic-assertions -->

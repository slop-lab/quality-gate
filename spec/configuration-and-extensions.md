<!-- akb-spec:format:v1 -->

# Configuration and extensions

Review pending. Evidence and open questions are in [the review inventory](review-inventory.md).

<!-- akb-spec:v1:config-root-and-nested -->
## Root and nested configuration

The CLI must accept the default root YAML configuration or a selected config path. Nested QG YAML configurations must inherit and override rules within their directory, with relative patterns interpreted from that directory. Root-only settings such as checks, presets, module selection, and artifact settings must not be accepted in nested configs.
<!-- /akb-spec:v1:config-root-and-nested -->

<!-- akb-spec:v1:config-path-overrides -->
## Rule settings and overrides

QG must resolve rule enablement, severity, options, and optional message for the matching path. A matching override can enable a default-disabled rule. A directory override with `scope: self` must apply to that directory rather than to its descendants. A non-string diagnostic message must be rejected during config loading.
<!-- /akb-spec:v1:config-path-overrides -->

<!-- akb-spec:v1:config-presets -->
## Recommended rules and optional presets

The default recommendation set must be independent of optional JS and test packages. Explicit presets must load rules from project-installed packages; overlapping selections must not register the same rule twice. Missing preset packages or references to rules from unloaded presets must report installation guidance.
<!-- /akb-spec:v1:config-presets -->

<!-- akb-spec:v1:config-custom-modules -->
## Project rule module loading

Root `ruleModules` entries must resolve project-relative modules and project-installed packages, including import-only and require-only exports. The CLI must accept rule collections and named or default providers. It must reject missing modules, invalid exports, and duplicate rule IDs. A configured module is executable project code, not just a declarative policy.
<!-- /akb-spec:v1:config-custom-modules -->

<!-- akb-spec:v1:api-rule-provider -->
## Rule provider contract

Core must be able to adapt a provider into rules and expose existing rules as a provider. Execution must carry the chosen scan and snapshot information, rule options, and host services including per-path resolution. Malformed provider metadata, duplicate IDs, and malformed execution results must fail instead of being accepted as valid diagnostics.
<!-- /akb-spec:v1:api-rule-provider -->

<!-- akb-spec:v1:api-path-rules -->
## Custom path rule helper

The path rule helper must support asynchronous policy callbacks, resolved path options, and filesystem discovery. In a changed scan it must check existing selected destinations and support reevaluating selected files when a configured shared input changes.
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

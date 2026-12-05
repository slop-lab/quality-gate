# Configuration and extensions

Review pending. Evidence and open questions are in [the review inventory](review-inventory.md).

## Root and nested configuration

Nested QG YAML configurations must inherit and override rules within their directory. Nested configs must reject `checks`, `hooks`, `scan`, `presets`, `ruleModules`, and `artifacts`; these are root-only settings.

## Rule settings and overrides

QG must resolve enablement, severity, options, and optional message for the matching path. A matching override can enable a default-disabled rule. A non-string diagnostic message must be rejected during config loading.

## Recommended rules and optional presets

The default recommendation set must be independent of optional JS and test packages. Explicit presets must load rules from project-installed packages and not register overlapping preset rules twice. A missing selected preset package must report installation guidance.

## Project rule module loading

Root `ruleModules` entries must resolve relative paths from the project root and accept absolute paths. Project packages must use import resolution first and retry with require resolution when the import entry is absent or unavailable through package exports. A failed module evaluation must not trigger another resolution attempt. URL specifiers and package import aliases are not supported.
Module discovery executes trusted project code; resolution, evaluation, and export failures must identify the configured specifier.

## Rule provider contract

Core must adapt providers into rules and expose existing rules as providers. An execution request must carry rule ID, root, mode, changed paths, staged selection, options, and severity separately from callable host services: filesystem, process, per-path configuration, cache, discovery, and artifacts.

## Custom path rule helper

In changed mode the path helper must check existing selected destinations once, in sorted order. If a configured shared input changes, it must reevaluate all selected files, with the same path filters as a full scan.

## Custom stdin adapter contract

The stdin adapter must support a custom tool's command and result protocol without requiring built-in tool registration. A missing tool must report the package's configured installation guidance.

## Rule test fixtures

The rule testing package must support temporary fixtures, custom filesystem and process providers, reusable caches, and synthetic changes without Git. For staged tests in Git fixtures it must be able to use the real index. Directory fixture copies must exclude `node_modules` and `dist` by exact name, and fixture paths must stay inside the temporary project.

## Diagnostic test assertions

The rule testing diagnostic assertion must support partial field matching and reusable regular expressions for messages. On mismatch it must report the expected and observed diagnostics.

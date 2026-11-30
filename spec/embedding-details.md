<!-- akb-spec:format:v1 -->

# Embedding and package boundaries

Review pending. Evidence and decisions: [review inventory](review-inventory.md).

<!-- akb-spec:v1:fixture-run-input-selection -->
## Fixture scan inputs

`runRule` must default to full mode unless given staged, working-tree, base, or head selection, in which case its default is changed. Explicit mode wins. The caller may supply a change provider or synthetic changes but not both, and a supplied filesystem takes precedence over the fixture or index filesystem.
<!-- /akb-spec:v1:fixture-run-input-selection -->

<!-- akb-spec:v1:fixture-option-layering -->
## Fixture option precedence

`runRule` must apply shorthand options at the root rule setting, shallowly merging object values, then let path overrides take precedence. The helper must preserve the configured message and enabled state unless the caller explicitly supplies a severity that changes enablement.
<!-- /akb-spec:v1:fixture-option-layering -->

<!-- akb-spec:v1:fixture-cleanup -->
## Fixture cleanup

Both fixture constructors must remove a partly populated fixture if population fails. A returned fixture must provide explicit cleanup that recursively removes only its fixture root and tolerates a missing root. Fixture read and write paths must reject absolute paths, backslashes, colons, NUL, and lexical escapes from the fixture root.
<!-- /akb-spec:v1:fixture-cleanup -->

<!-- akb-spec:v1:provider-discovery-metadata -->
## Rule discovery metadata

`createRulesFromProvider` must accept synchronous or asynchronous discovery and retain metadata order. Every entry must have an ID that is not blank, string name and description, valid default severity, at least one supported scan mode, recognized scope and fix kind, and a string array of required inputs. Duplicate IDs must reject discovery.
<!-- /akb-spec:v1:provider-discovery-metadata -->

<!-- akb-spec:v1:path-callback-diagnostic -->
## Path callback contract

The path-rule helper must be opt-in. It must pass resolved options, configured severity, and host services to each selected path's callback. `undefined` means no failure; a returned message becomes a file diagnostic for that path. Its `files`, `ignoredPaths`, and `ignoredDirectories` settings must be arrays of strings when given.
<!-- /akb-spec:v1:path-callback-diagnostic -->

<!-- akb-spec:v1:node-package-binary -->
## Project Node binary selection

`resolveNodePackageBinary` must read the requested package manifest from project-local Node resolution and accept either a string `bin` or an object entry named for that package. It must resolve the entry relative to the manifest directory. Missing manifests must offer installation guidance; a missing binary declaration must identify the package.
<!-- /akb-spec:v1:node-package-binary -->

<!-- akb-spec:v1:unittest-defaults -->
## Python discovery defaults

The unittest adapter must default to `python3` on non-Windows hosts or `python` on Windows, with an explicit `python` override. Discovery defaults are directory `tests`, pattern `test*.py`, and no explicit top-level directory. The adapter must pass `-B` to prevent compiled bytecode output.
<!-- /akb-spec:v1:unittest-defaults -->

<!-- akb-spec:v1:git-tracked-scan-scope -->
## Tracked path policy scope

The ignored-tracked and local-only path rules must consult the Git tracked list even in changed mode. The local-only rule must allow replacement of the default forbidden component list and apply explicit ignore globs; matches are exact path components, not substrings. A failed Git listing must fail the rule.
<!-- /akb-spec:v1:git-tracked-scan-scope -->

<!-- akb-spec:v1:api-file-rule-bundles -->
## File rule bundles

The file rules package must expose `layout`, `limits`, `markdown`, and `source` library presets and combine their rule arrays in that order for `rules`. Selecting these exported arrays must not change a member rule's default severity or enablement.
<!-- /akb-spec:v1:api-file-rule-bundles -->

<!-- akb-spec:v1:api-js-rule-bundles -->
## JS rule bundles

The `js` preset must combine directive, fixture-copy, package-name, and package-manager rules. `js-directives` must select only directive rules and `js-test-fixtures` only fixture-copy rules. These selections must expose the same rule objects as `js` so selecting overlapping presets does not duplicate a rule.
<!-- /akb-spec:v1:api-js-rule-bundles -->

<!-- akb-spec:v1:data-default-artifact-patterns -->
## Built-in generated patterns

With defaults enabled, the registry must recognize npm, pnpm, Yarn, and Bun lockfiles, TypeScript build info, minified JS and CSS, and source maps by their defined paths at any depth. The built-in registry must not classify a path by inspecting its contents.
<!-- /akb-spec:v1:data-default-artifact-patterns -->

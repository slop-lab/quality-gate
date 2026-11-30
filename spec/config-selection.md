<!-- akb-spec:format:v1 -->

# Configuration selection and validation

Review pending. Evidence and decisions: [review inventory](review-inventory.md).

<!-- akb-spec:v1:config-root-priority -->
## Root config filename priority

With no explicit config path, the CLI must use the first existing root file in this order: `.qg.yaml`, `.qg.yml`, `qg.config.yaml`, `qg.config.yml`. Only a missing file advances to the next name. `--config` selects an absolute path or a path relative to `--root`; a selected file that cannot be read or parsed must fail instead of falling back.
<!-- /akb-spec:v1:config-root-priority -->

<!-- akb-spec:v1:config-nested-order -->
## Nested config order

Only `.qg.yaml` and `.qg.yml` may supply nested settings. Discovery must skip the `.git`, `.qg`, `dist`, and `node_modules` directory trees. Root overrides come first; nested configs apply by increasing depth and then path order. Each nested config contributes directory-scoped `rules` before its own explicit overrides.
<!-- /akb-spec:v1:config-nested-order -->

<!-- akb-spec:v1:config-override-merge -->
## Rule setting merge

Rule metadata defaults must be merged with root settings and then each matching override in order. A later rule message replaces the earlier one only when supplied. Object options merge shallowly, replacing a whole nested value on the same key. `off` disables the rule and does not erase carried options or messages; a later enabled severity may turn it back on.
<!-- /akb-spec:v1:config-override-merge -->

<!-- akb-spec:v1:config-directory-scope -->
## Directory override scope

A directory-scoped override must interpret `files` and `excludedFiles` relative to its selected directory. `self` matches the named directory for directory diagnostics and its direct files for file diagnostics; `subtree` or omitted scope includes descendants. The selected directory itself must not match as a file, and sibling paths must never match the scoped override.
<!-- /akb-spec:v1:config-directory-scope -->

<!-- akb-spec:v1:config-glob-syntax -->
## Core glob matching

Core glob matching must consume the entire path, including names containing a newline. `*` and `?` must not cross a slash; `**` may cross slashes and `**/` may match zero directories. Other characters special to regular expressions must be literal. An override's exclusion patterns take priority over its inclusion patterns.
<!-- /akb-spec:v1:config-glob-syntax -->

<!-- akb-spec:v1:config-check-shapes -->
## Check declaration shapes

Both root `checks` and `hooks.preCommit.checks` must accept an ordered list of named objects or a mapping with check names as keys. Names and explicit working directories cannot be blank. Messages must be strings and explicit timeouts positive finite numbers. Working directories must use project-relative slash syntax with no `..` segment, absolute root, backslash, or drive colon.
<!-- /akb-spec:v1:config-check-shapes -->

<!-- akb-spec:v1:config-module-export-order -->
## Rule module export selection

A configured module must select the first non-null export among `rules`, `ruleProvider`, and `default`. It must validate the chosen value without falling through if that value has an invalid shape. Repeated identical module specifiers must be loaded once per catalog construction, and different modules that introduce the same rule ID must fail.
<!-- /akb-spec:v1:config-module-export-order -->

<!-- akb-spec:v1:config-unloaded-rule-settings -->
## Settings for unloaded rules

An enabled setting for an unloaded rule, in the root or in an override, must fail at catalog load and identify the missing ID and available loading methods. An explicitly `off` setting for an unloaded rule must not require installing its package.
<!-- /akb-spec:v1:config-unloaded-rule-settings -->

<!-- akb-spec:v1:provider-diagnostic-validation -->
## Provider diagnostic validation

Each result from `RuleProvider.execute` must have a diagnostics array. Each diagnostic must identify the requested rule, carry a string message, use a supported severity and scope, and use a string path if supplied. The adapter must reject the whole result on an invalid entry, not filter it out.
<!-- /akb-spec:v1:provider-diagnostic-validation -->

<!-- akb-spec:v1:artifact-definition-conflicts -->
## Generated definition conflicts

The generated artifact registry must reject conflicting definitions with the same ID and accept repeated equivalent definitions. Definitions must require an ID and nonempty project-relative glob strings. The registry must copy definitions on construction and when exposing matches so callers cannot alter classification by mutating the input or output arrays.
<!-- /akb-spec:v1:artifact-definition-conflicts -->

<!-- akb-spec:v1:artifact-exclusion-precedence -->
## Generated path exclusions

A project `artifacts.generated.exclude` match must make a path a source input regardless of matching definitions. A definition's `excludedFiles` may cancel only that definition. `defaults: false` must remove the core default definitions without disabling caller or rule contributions or the project include list.
<!-- /akb-spec:v1:artifact-exclusion-precedence -->

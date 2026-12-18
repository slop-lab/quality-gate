# Plugin Contract

Plugins provide rules and optional input providers. A plugin should be portable across CLI and server usage.

This document combines the current rule interface with future plugin design
requirements. Today, library callers pass `Rule` objects and injectable
providers to `runQualityGate`; the CLI loads its default set from the separate
`@slop-lab/qg-rules-recommended` package. Core does not depend on rule packages.
The CLI can additionally load `@slop-lab/qg-rules-js` through the `js` preset,
or its focused `js-directives` and `js-test-fixtures` selections. Root `ruleModules`
loads local modules and installed packages for rules or directory inventory exclusions. Public
`RuleProvider` and `RuleExecutor` interfaces support subprocesses, external
daemons, and other transports; see [rule execution providers](rule-providers.md).
See [custom file path policies](file-paths.md) for the `createFilePathRule` helper.
Plugin lifecycle hooks, rich input discovery, and automatic fix application are
not implemented.

## Loading an external rule pack

Install a trusted rule pack in the consumer project and select it in the root
`.qg.yaml`. Installation and loading are separate; QG does not install plugins.

```yaml
ruleModules: ["@example/qg-notes"]
rules:
  example/note-name: error
```

Use an installed package name or exported subpath, a local path starting with
`.` (such as `./rules.mjs`), or an absolute file path. Relative paths resolve
from the QG project root, not the current directory or the config file's
directory. Package resolution starts at the project root and uses Node's
`import` conditions first, with `require` resolution as a fallback when the
import entry cannot be resolved. A module that fails during evaluation is not
retried as a different export. URLs and package import aliases are not supported.

Export a `rules` array of `Rule` objects (each with `metadata` and `check`), a
`ruleProvider` implementing `getRules()` and `execute()`, or either value as a
default export. CommonJS modules can assign the value directly to
`module.exports`. QG selects the first non-null value in `rules`,
`ruleProvider`, `default` order. If that value is malformed, QG fails rather
than trying another export. See the [runnable example](../examples/external-rules/README.md)
for a module that can be used as a local file or published separately.

Repeated identical specifiers are deduplicated. Rule IDs must be unique
across all loaded packs and built-in rules; use a namespace you own. Configure
IDs via `rules` or `overrides`, respecting each rule's `defaultEnabled` setting.
An enabled setting for a rule that was not loaded is a configuration error.
Use `qg rules --format json` to inspect the loaded catalog. Module resolution,
evaluation, and validation failures are CLI errors (exit status `2`).

**Trust boundary:** plugins execute as ordinary Node.js code with QG's process
permissions, including during catalog discovery and when all plugin rules are
off. Validation is not a sandbox. Only run QG on trusted configuration and
plugin code. Configuration and module code come from the working tree even
when checking staged files. Restart a running daemon after changing a plugin
or its dependencies.

## Directory inventory exclusions

A rule module can additionally export `directoryMdExcludedPaths`, an array
of QG-root-relative globs. The module may export this array on its own or
alongside rules or a provider. The CLI combines the patterns from all loaded
modules with the built-in exclusions for `docs/directory-md-policy`.

```js
export const directoryMdExcludedPaths = ["**/generated/", "**/schema.lock"];
```

Projects can restore specific paths with the rule's `includedPaths` option,
which is relative to the config file that declares it.
Library callers can pass the same array to `createDirectoryMdPolicyRule` from
`@slop-lab/qg-rules-files`. See the [directory inventory example](../examples/directory-md/README.md)
for path matching and override scope.

## Principles

Plugins must be:

- deterministic for the same inputs;
- explicit about required scope and expensive inputs;
- safe to run repeatedly in a persistent process;
- compatible with changed scans and full scans when declared;
- isolated from unrelated workspaces;
- clear about external tool dependencies;
- conservative with automatic fixes.

Plugins should not:

- shell out to Git when the runner already provides Git data;
- maintain unbounded global caches;
- read arbitrary repository files without declaring the need;
- write files directly during normal checks;
- depend on wall-clock time, network calls, or host-specific state unless explicitly configured.

## Rule Metadata

Each rule declares:

- `id`: stable rule ID, such as `gitkeep/no-lone-gitkeep`
- `name`
- `description`
- `defaultSeverity`
- `defaultEnabled` (optional; defaults to `true`)
- `preserveDiagnosticSeverity` (optional; retain lower native severities, capped by configured severity)
- `when` (optional; a root file-presence gate evaluated before execution)
- `ignoreGeneratedArtifacts` (optional; opt content checks into shared artifact exclusions)
- `generatedArtifacts` (optional; static artifact pattern registrations)
- `supports`: `changed`, `full`, or both
- `scope`: `file`, `directory`, `package`, or `repo`
- `requires`: requested inputs
- `defaultOptions` (optional)
- `fixable`: `none | suggestion | edit`
- `docsUrl` (optional)

Runtime option schemas are a future extension; `RuleMetadata` does not
currently expose an `optionsSchema` field.

Rule IDs are part of the public contract and should not be renamed casually.

The runner applies `qg-suppress` HTML-comment directives to located diagnostics
after rule execution, using the same filesystem snapshot as the check.
Diagnostics can set `suppressible: false` for policy errors that must not be
hidden by inline comments, such as missing suppression reasons. Project rule
configuration still applies. Columns are one-based UTF-16 positions.
Diagnostics whose `path` refers to a directory set `pathKind: "directory"`;
the default is `file`. Aggregate directory rules resolve options with
`context.resolveConfig(path, "directory")`. These distinguish self-only
directory overrides from settings for a file at the same relative path.
See [directory limits and configuration scopes](directory-limits.md).

## Testing custom rules

Use `@slop-lab/qg-rule-test-utils` as a development dependency alongside core.
`createFixture` creates temporary projects, `runRule` executes one rule with
typed options or full configuration, and `assertDiagnostic` checks selected
fields. The helper supports synthetic changed paths, real staged Git input,
process/filesystem mocks, cache stores, generated artifacts, and path overrides.
See the [test utility guide](../packages/rule-test-utils/README.md) for examples,
configuration precedence, and fixture cleanup.

## Useful Inputs

The current `RuleContext` provides normalized changes, filesystem and process
providers, scan mode, resolved options and severity, path-specific config
resolution, and a rule-owned cache. Filesystem reads use the index during
staged CLI checks and the working tree otherwise.
The shared `discovery` API supports nearby filename conditions and nearest
ancestor marker lookup. See [file policies](file-policies.md) for conditions,
automatic rule gates, and the per-scan snapshot/cache contract.
The `artifacts` query API exposes generated classifications. Participating
content rules check `context.resolveConfig(path).enabled` before reading or
executing tools; that result includes shared generated exclusions and the
per-rule `includeGenerated` option. See [generated artifacts](generated-artifacts.md)
for project settings and rule/plugin registrations. Filesystem and discovery
providers still expose generated files to targeted integrity checks.

The target input model may additionally provide:

- normalized Git changes;
- current file content;
- previous file content for changed paths;
- file metadata and content hash;
- directory listings;
- package graph;
- dependency manifests;
- language config files such as `tsconfig.json`;
- ignore rules and effective include/exclude filters;
- baseline diagnostics;
- changed lines when available;
- user-selected scan mode;
- CI metadata when explicitly enabled.

Filesystem reads are requested through the context API. Rules currently decide
what to cache and when to refresh it; richer runner-managed input caching is
future work.

## Changed Scan Rules

Changed-scan rules must be clear about what "affected" means.

Examples:

- File rule: inspect only added or modified files matching the rule pattern.
- Directory rule: inspect directories containing changed files, deleted files, or renamed file endpoints.
- Package rule: inspect packages containing changed files.
- Repo rule: inspect repository-level metadata only when a changed path can affect that metadata.

The `gitkeep/no-lone-gitkeep` rule is a directory rule. It must inspect directories affected by added, modified, deleted, or renamed paths and report when a directory contains only `.gitkeep`.

## Full Scan Rules

Full-scan rules should operate over the entire configured include set. They may reuse the same scope model:

- file rules iterate over matched files;
- directory rules iterate over matched directories;
- package rules iterate over discovered packages;
- repo rules run once per workspace.

Full scan support is important for scheduled validation and for catching pre-existing issues that are outside the current change set.

## Persistent Workspace Rules

Plugins must assume they may run in a long-lived process.

Requirements:

- no process-wide mutable state unless keyed by workspace and config hash;
- cleanup hooks for expensive resources;
- bounded memory usage;
- no stale diagnostics after files change;
- no reliance on current working directory after initialization;
- no mutation of shared objects from the runner.

Future support for plugins that start external services, such as language
servers, will require lifecycle hooks and cache keys so the runner can restart
them when config or dependency state changes. The current rule interface has
no lifecycle hooks.

## External Tools

The JS rule package provides opt-in Biome, Prettier, and ESLint adapters.
See [external tools](external-tools.md) for their current contracts. They
send snapshot contents through stdin, use the rule cache, and can connect to
an independently managed Biome server without lifecycle hooks.

Plugins may wrap existing tools, but they must declare:

- executable name;
- version requirement;
- config files used;
- whether output is cacheable;
- whether the tool supports changed-path filtering;
- whether the tool reads the whole project even for changed scans.

A future `qg explain` command should expose this so users understand
why a scan is slow or why a rule is unavailable. That command and structured
external-tool metadata are not currently implemented.

## Fixes

Fixes are optional and must be represented as structured edits.

Fix levels:

- `suggestion`: human-readable remediation only.
- `edit`: file edits that the runner can apply.

Rules must not delete files or modify directories directly. For example,
`gitkeep/no-lone-gitkeep` can suggest deleting `.gitkeep`. The current runner
only returns the suggestion; a future fix implementation must require an
explicit request and rule opt-in before applying edits. The CLI has no `--fix`
option today.

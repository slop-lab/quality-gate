# CLI

Quality Gate uses the same runner for standalone checks and the optional
project daemon. Examples below use `qg`; in a project with a local
installation, prefix it with `pnpm exec`.

## Commands

### `check`

Run rules followed by shared command and test checks. Running
`qg` without a command is an alias for `qg check`. Successful text-mode checks print `PASS`; warnings and
errors remain visible. Explicit JSON output keeps the structured result.

```sh
qg check
qg check --staged
qg check --changed --base origin/main
qg check --full
qg check --rules-only
qg check --working-tree
qg check --format json
```

The default scan mode is `changed`: the CLI selects staged paths and reads
their contents from the Git index. Staged selection checks each changed file
in full, not just the changed lines. Configuration files are loaded from the
working tree.

Use `--full` or set `scan.defaultMode: full` in the root config to scan the
working tree under the selected root. Built-in rule traversal skips untracked
paths ignored by Git, but still considers tracked paths and untracked paths that
Git does not ignore. Outside Git, traversal does not apply Git ignore rules.
Rule-specific exclusions still apply. This selection does not change which
files external checks inspect.

Supported options:

- `--rules-only`: skip shared command/test checks and run only rules.
- `--profile`: bypass the daemon and report phase and per-rule wall times in
  milliseconds as JSON on stderr. Diagnostic output and exit codes are unchanged.
- `--changed`: select changed mode and disable the default staged selection.
- `--full`: select full mode and disable the default staged selection.
- `--base <ref>`: base ref for a non-staged ref comparison.
- `--head <ref>`: head ref for a non-staged ref comparison (default: `HEAD`).
- `--staged`: select staged changes and index contents (default).
- `--working-tree`: select unstaged tracked changes and working tree contents.
- `--format <stylish|json>`: select output format (default: `stylish`).
- `--root <path>`: workspace root (default: current directory).
  From `packages/web/`, use `qg check --root ../.. --full` for the monorepo root.
- `--config <path>`: root YAML config path, relative to the workspace root or absolute.
- `-h`, `--help`: show help.

Ref comparisons use `git diff <base>...<head>`. The base is `--base`, then
`scan.base`, then `HEAD`. Thus `--changed` alone compares `HEAD...HEAD` and
normally finds no changes. Use `--changed --base origin/main` to compare a
branch against its merge base. `--base` alone does not disable staged mode.
Ref comparisons select paths from Git but read current working tree contents.
`--working-tree` uses `git diff` against the index; it excludes staged-only
changes and untracked files. Scan selection flags are processed in order, so
prefer one selection per invocation.

### `run-hook pre-commit` and `hooks install`

Install the published CLI as a development dependency and install the hook:

```sh
npm install --save-dev @slop-lab/qg
npx qg hooks install
```

With pnpm, use `pnpm add -D @slop-lab/qg` and `pnpm exec qg hooks install`.
The installer writes an executable `pre-commit` hook in Git's effective hooks
directory, including `core.hooksPath` and linked worktrees. Run it once per
clone, or add `"prepare": "qg hooks install"` to an existing project's package
scripts (merge it with an existing prepare script). It uses the project-local
CLI and does not download packages during commits. Reinstalling a QG hook is
idempotent. For an existing custom hook, first migrate its checks into QG, then
use `qg hooks install --force`; the previous script is backed up before replacement.

The hook runs `qg run-hook pre-commit`. That command always checks staged paths and index
contents, even if `scan.defaultMode` is `full`. Like `qg` and `qg check`, it then
runs shared `checks` from the **root** configuration in declaration order:

```yaml
rules:
  external/biome:
    severity: error
    options: { mode: format }

hooks:
  preCommit:
    installation: auto

checks:
  lint: npm run lint
  typecheck:
    run: npm run typecheck
    message: "Fix type errors before committing."
  js-tests:
    type: vitest
    cwd: apps/web
  rust-tests:
    type: cargo
    args: [--workspace]
```

Use the check name as the YAML key. Write `test: just test` for a one-line command.
Use `run: just test` with the expanded form to add a message or timeout. QG splits
commands on whitespace, honors single and double quotes, and passes backslashes,
variables, and globs literally. For shell syntax, invoke a shell explicitly with
`run: sh -c 'lint && typecheck'`. Existing lists with `name`, `command`, and `args`
remain supported, including in `hooks.preCommit.checks`.

Install only the test adapters used by the project. QG loads each adapter from
the project by its `type`. Existing `node-test` and `unittest` declarations now
require their corresponding package.

| Type | Project dependency | Options |
| --- | --- | --- |
| `node-test` | `@slop-lab/qg-test-adapter-node-test` | Required `files` paths or globs; optional `cacheInputs` for incremental checks. |
| `unittest` | `@slop-lab/qg-test-adapter-unittest` | Optional `python`, `startDirectory`, `pattern`, and `topLevelDirectory`. |
| `jest` | `@slop-lab/qg-test-adapter-jest` | Uses the installed `jest` package in CI mode. Optional `args` are Jest flags. |
| `vitest` | `@slop-lab/qg-test-adapter-vitest` | Runs the installed `vitest` package once. Optional `args` follow `run`. |
| `cargo` | `@slop-lab/qg-test-adapter-cargo` | Runs `cargo test` with Cargo from `PATH`. Optional `args` follow `test`. |

See the [checks API](checks-api.md) for defaults and the Node reporter, and the
[Cargo adapter](../packages/test-adapter-cargo/README.md) for build artifacts.
Successful checks produce one final `PASS`. Failures include tool output.

All checks support `timeoutMs` (default 120000) and `message` (default a failure
description). Set `cwd` to a project-relative directory for checks in packages or
crates. Tools resolve from this directory and run against the working tree.
Use rule adapters such as
`external/biome`, `external/prettier`, or `external/eslint` for formatter/linter
checks of staged contents. Install and configure the selected tool locally.
For Biome 2.5.15, use the adapter's `format` mode for staged formatting and a
hook command (such as `npm run lint` running `biome check .`) for full lint and
assist validation: its stdin `check`/`lint` protocol does not provide reliable
pass/fail diagnostics. The working-tree check includes unstaged changes.

Any rule error, command failure, missing command, or timeout blocks the commit.
Checks are evaluated even if another check fails. Failure output and
configured recovery messages appear in text output; JSON output includes
command details and stdout/stderr in diagnostic metadata. Both `qg` and
`qg check` (including `--staged` and `--full`) run shared checks after rules.
Use `qg check --rules-only` to run only rules; this option is unavailable in hook
mode so a commit cannot skip its configured checks. Existing
`hooks.preCommit.checks` remain supported as additional hook-only checks, executed
after shared checks. Move them to top-level `checks` to run them in both modes.
To reproduce the complete hook manually, run `npx qg run-hook pre-commit` or `pnpm exec qg run-hook pre-commit`.

Hook installation is verified automatically at CLI startup, separately from rule
scans. A missing, outdated, non-executable, or unrecognized hook produces a setup
warning on **stderr**, with installation instructions. It does not change rule
diagnostics, JSON stdout, or the exit status. Help and hook installation skip
this check; outside a Git worktree it is not applicable. Successful automatic
setup is silent, while explicit hook installation prints `OK`. No separate
doctor command is needed.

The check uses Git's effective hooks directory and compares the installed hook
with QG's current generated script. Custom wrappers and other hook managers are
not inferred from shell text. `hooks.preCommit.installation` controls the startup
behavior with one field:

- `check` (default): verify installation and warn without modifying Git hooks.
- `auto`: install a missing QG hook, update an outdated QG hook, or repair its
  executable permission. Existing custom hooks are left intact with an
  actionable warning; automatic setup does not use `--force`.
- `off`: skip automatic verification and installation.

For a clone using another hook manager or intentionally not installing hooks:

```yaml
hooks:
  preCommit:
    installation: off  # check (default), auto, or off
```

This disables automatic hook setup only. `qg run-hook pre-commit` still
runs staged rules and all configured additional checks. The setting is allowed
only in the root configuration and applies equally to implicit `qg`, explicit
`qg check`, and other operational CLI commands, including daemon clients.

### Incremental Node tests

Use a named `node-test` check for each independently runnable suite. Set
`cacheInputs` to opt in and declare the suite's additional dependencies:

```yaml
checks:
  web-tests:
    type: node-test
    cwd: apps/web
    files: ["test/**/*.test.mjs"]
    cacheInputs: ["apps/web/src/**/*", "apps/web/test/fixtures/**/*", "apps/web/package.json", "pnpm-lock.yaml"]
```

`files` is relative to `cwd`; `cacheInputs` is relative to the project root.
During changed scans, QG skips a suite only if it previously passed and its
selected test files, declared inputs, Node runtime and environment are unchanged.
This uses working-tree contents, including untracked files matched by the globs,
not the Git diff used for rules. Failures and timeouts are never cached. An
unmatched input glob disables caching for that run; unmatched test globs still
fail the check.

Declare all inputs that can affect the suite, including shared code, fixtures,
manifests, lockfiles and build outputs that tests read. Use `cacheInputs: []`
only for self-contained tests. Leave caching off for tests that depend on
external state such as live services or time. QG does not infer dependencies
from imports. Command checks, `qg check --full` and the pre-commit hook always
run normally. Add `/.local/` to the root `.gitignore`. To discard a cached pass,
use `qg cache clear --rule checks/<name>`.

### Custom rule modules

Load project rules through top-level `ruleModules` in the root configuration:

```yaml
ruleModules: ["./qg-rules.mjs"]
rules:
  project/feature-entry: error
```

Modules export a named `rules` array, a named `ruleProvider`, or either as the
default export. Relative paths resolve from the QG root; packages resolve from
its dependencies. Duplicate IDs and malformed modules fail explicitly.
`qg rules` includes custom rules, and normal checks and hooks run enabled rules.
Modules load from the working tree; restart persistent daemons after code changes.
See [file path policies](file-paths.md) for regex and code-based rules, or
[rule execution providers](rule-providers.md) for public subprocess/daemon interfaces.

### `daemon`

One optional daemon can run per project. `check` uses its local socket when
available and falls back to an in-process run when no daemon can be reached.

```sh
qg daemon start
qg daemon status
qg daemon stop
```

`start` runs in the foreground. Use another terminal for checks, or a process
supervisor to keep it running. Windows uses a named pipe derived from the
absolute project path; other platforms use a Unix-domain socket at
`.local/cache/qg/daemon.sock`. Named pipes are released automatically
when the daemon stops. Persistent caches use the same project-local directory
on every platform.
Restart running daemons after updating the CLI so clients and the daemon use
the same protocol version.

The daemon watches workspace directories as change hints and reads the Git
index again on each staged check. Rule-owned caches survive restarts under
`.local/cache/qg/rules/`. Standalone checks use no persistent rule
cache. Add `.local/` to the project's `.gitignore`.

### `rules`

List built-in rule metadata.

```sh
qg rules
qg rules --format json
```

The CLI loads language-independent Git and file rules from
`@slop-lab/qg-rules-recommended`. `qg rules` lists the rules loaded for the
current project's root configuration.

The opt-in [`docs/directory-md-policy` rule](../examples/directory-md/README.md)
validates directory descriptions and Git path inventories.

Optional language/tooling packages must be installed separately and explicitly
selected in the **root** `.qg.yaml`:

```sh
npm install --save-dev @slop-lab/qg-rules-js
```

```yaml
presets: [js]
```

`js` loads the whole `jsRules` collection from `@slop-lab/qg-rules-js`:
JS directives, fixture practices, package names and pnpm integrity. Focused
`js-directives` and `js-test-fixtures` presets load subsets from the same package.
Installed packages alone do not activate presets. Overlapping selections load
each rule once. Missing packages and enabled rules from unloaded collections
fail with setup guidance. Nested configs cannot select presets.

The same package can be loaded through `ruleModules: ["@slop-lab/qg-rules-js"]`.
Library callers pass composed `Rule[]` arrays directly to `runQualityGate`.

### `cache`

Clear one rule's persistent cache for the selected project.

```sh
qg cache clear --rule docs/valid-reference
qg cache clear --rule docs/valid-reference --root /path/to/project
```

Each rule owns its cache keys and refresh policy. Core provides isolated
namespaces, content hashing helpers, and atomic persistence.

## Document references

`docs/valid-reference` checks local Markdown links, images and reference-style
links against the same filesystem snapshot as the scan. Relative targets resolve
from their document, and root-relative targets resolve from the QG root. It
ignores URLs, comments, code examples and ordinary slash-separated prose.
Deleting or renaming targets also rechecks unchanged documents.
The original strict prose policy is available with
`options: { referenceStyle: slash-delimited }`.
See [document references](document-references.md) for options and suppression.

## File length and generated artifacts

`files/max-lines` warns above 500 lines and errors above 1000 lines by default.
Its `warningLimit` and `limit` options control those thresholds. Generated
lockfiles and other registered artifacts are skipped across participating
content rules. Add shared patterns through root `artifacts.generated.include`,
use `exclude` for source exceptions, or enable `includeGenerated` for one rule.
See [generated artifacts](generated-artifacts.md) for defaults and extension
registration.

`files/max-files-per-directory` counts direct files per directory, warning above
50 and erroring above 100. Generated files are excluded by default. See
[directory limits](directory-limits.md) for options and self-only settings.

## Required repository and companion files

`repo/require-readme` and `repo/require-gitattributes` are enabled by default.
They require root `README.md` and a root `.gitattributes` establishing
`* text=auto eol=lf`, including during changed and staged scans.
The opt-in `files/required-companions` rule supports conditions based on nearby
files, such as requiring a package README wherever a manifest exists.
See [file policies](file-policies.md) for configuration and discovery semantics.

`docs/directory-md-policy` checks existing inventories by default; it does not
require new ones. See the [directory inventory example](../examples/directory-md/)
for the concise format and stricter options.

## JavaScript type checking

`js/require-ts-check`, provided by the separately installed
`@slop-lab/qg-rules-js`, is enabled after selecting `presets: [js]`. JavaScript files must have an effective `// @ts-check`
directive before executable code. It checks `.js`, `.jsx`, `.mjs`, and `.cjs`
files in full or changed scans, using index contents for staged checks.

```js
#!/usr/bin/env node
// @ts-check
console.log("Checked JavaScript");
```

Leading whitespace and copyright comments are allowed. A string containing
the directive, a block comment, or a comment after code does not count.
The last leading `@ts-check` or `@ts-nocheck` directive wins. The rule requires
the explicit file directive even when a project's TypeScript config sets
`checkJs: true`.

```yaml
rules:
  js/require-ts-check:
    severity: error
    options:
      ignoredPaths: ["vendor/**"]
```

`extensions` and `ignoredDirectories` can override the defaults. `.git`,
`.local`, `.qg`, `node_modules`, and `dist` are ignored by default. Nested
configuration and path overrides can disable the rule for specific files.
For legacy files, use a [pinned baseline](generated-artifacts.md#reducing-legacy-violations)
instead of a list of per-file exclusions.

## Markdown characters

`markdown/allowed-characters` is enabled by the recommended rule set. It
checks `.md`, `.markdown`, and `.mdx` files (case-insensitive), including code
blocks, links, and comments. The default allows printable ASCII, tab, CR, LF,
and common visible typography: curly quotes, dashes, ellipses, arrows, math
signs, and box-drawing symbols. Invisible spacing or controls, full-width
lookalikes, emoji, and non-ASCII letters still require an explicit exception.
Set `allowTypography: false` to restore ASCII-only defaults. Diagnostics give
the Unicode code point and one-based line and UTF-16 column.

Add languages or characters in the project's `.qg.yaml`:

```yaml
rules:
  markdown/allowed-characters:
    severity: error
    options:
      allowedLanguages: [ko, ja]
      allowedCharacters: ["\u2103"] # Degrees Celsius sign.
      ignoredPaths: ["vendor/**"]
  qg/require-suppression-reason: error
```

`allowedLanguages` accepts language tags such as `ko`, `ja`, `fr`, or
`zh-TW` and permits letters, marks, and numbers in their writing systems.
Korean permits Hangul; Japanese permits Hiragana, Katakana, and Han.
These are writing-system allowances, not dictionary checks. They do not permit
additional punctuation or invisible formatting characters. English tags do not
extend the default alphabet. `allowedScripts` accepts Unicode script names such as `Greek`
or `Cyrillic` for explicit writing-system control. `allowedCharacters` adds
the code points in each string, including explicitly requested punctuation.
Unicode escapes work in YAML double-quoted strings.

`extensions` can override the checked file extensions. `ignoredPaths` accepts
repository-relative globs; nested configs and path overrides work as for other
rules. `.git`, `.local`, `.qg`, `node_modules`, and `dist` are excluded from
document discovery.

The recommended set also rejects extra table padding and redundant row numbers;
see [Markdown table style](markdown-tables.md).

## Git ignore rules

`git/no-ignored-tracked-files` checks the complete index. Remove reported
files from the index, narrow the ignore, or configure `ignoredPaths`.

The opt-in `git/no-nested-gitignore-patterns` checks placement, not Git behavior.
It reports patterns that begin with two or more literal directory components
before the target or first wildcard directory.
For example, move `src/packages/*/node_modules` from the root `.gitignore` to
`src/.gitignore` as `/packages/*/node_modules`. This keeps one literal directory
component in the local pattern and preserves its relative scope. Shared patterns
such as `node_modules/` or `**/cache/` and direct-child patterns like `/build/`
can remain in the parent file.

The rule reports each misplaced line in changed `.gitignore` files in a changed
scan, using staged content for staged scans. Full scans also check unchanged
`.gitignore` files, excluding `.git`, `.local`, `.qg`, `node_modules`, and `dist`
directories. Moves are suggestions only: check precedence with other ignore
patterns, especially negations, before moving a line.

## Suppressions

The runner applies HTML-comment directives to diagnostics with a file path and
line number. Name the rule (or comma-separated rule IDs), then add a reason
after `:`. `qg/require-suppression-reason` checks Markdown by default and
requires non-empty reasons for every suppression except the closing end
marker. Configure its `extensions` or `ignoredPaths` to change its file scope.
Its diagnostics cannot themselves be suppressed by comments; project config
can change or disable the rule.

The default scope is the immediately preceding whitespace-delimited word,
including attached quotes or punctuation. A marker can touch the word or be
separated by ASCII spaces or tabs, and must stay on the same line. It covers
all invalid characters in that word, not other words or other rules:

```md
“quoted” <!-- qg-suppress markdown/allowed-characters: preserve source spelling -->
```

Use these forms for a larger, explicit scope:

```md
“two” “words” <!-- qg-suppress-line markdown/allowed-characters: verbatim quotation -->
<!-- qg-suppress-next-line markdown/allowed-characters: original language -->
한글
<!-- qg-suppress-start markdown/allowed-characters: verbatim excerpt -->
日本語
“quotation”
<!-- qg-suppress-end -->
```

`qg-suppress-line` covers the comment's starting line. `qg-suppress-next-line`
covers the line after the comment ends. Paired start/end directives cover
content between the two comments and support nesting. An end marker without
rule IDs closes the most recent open group; specifying rule IDs closes the
latest open range for each listed rule. Unmatched starts or ends do not
suppress anything. Comments are recognized in source text, including code
examples. In staged mode, both text and suppression comments come from the
Git index.

## Exit Codes

- `0`: no error diagnostics, or a successful utility command.
- `1`: at least one error diagnostic, or daemon status/stop found no daemon.
- `2`: CLI usage, configuration, or execution error.

Warnings and informational diagnostics do not cause check failure.

## Config

The CLI automatically loads `.qg.yaml` or `.qg.yml`. A file
at the workspace root supplies repository defaults. A file in any nested
directory normally applies to that directory and all descendants, like `.gitignore`.
Nested rules inherit and override parent options; paths in nested `overrides`
are relative to the directory containing that config. Later, deeper matching
configs win. The root-only alternatives `qg.config.yaml` and `qg.config.yml`
are also supported.
Automatic nested discovery skips Git-ignored untracked configs and still
loads tracked configs from the working tree, including in staged scans.
An explicit `--config` path is not subject to nested discovery.
For settings that should apply only to a directory and its direct files,
use an override with `directory` and `scope: self`. A nested override may use
`scope: self` alone to select the directory containing that config. With a
directory selector or scope, optional `files`/`excludedFiles` filters are
relative to the selected directory; omitted `files` defaults to `**`.
See [directory limits](directory-limits.md) for examples. This controls which
settings inherit; ordinary rules elsewhere retain their existing defaults.

Configuration is YAML. Supported root fields are `scan`, `artifacts`, `rules`,
and `overrides`. `artifacts` and `scan` are only allowed in the root config; `scan` supports
`defaultMode` (`changed` or `full`) and `base`. JavaScript/TypeScript config
files and a `defineConfig` export are not currently supported.

```yaml
# .qg.yaml (repository root)
scan:
  defaultMode: changed
  base: origin/main

rules:
  files/max-bytes:
    severity: error
    options:
      limit: 1000000
      ignoredPaths: ["vendor/**"]
```

```yaml
# packages/.qg.yaml
rules:
  files/max-line-length:
    severity: warning
    options: { limit: 120 }

overrides:
  - files: ["*/generated/**"]
    rules:
      files/max-bytes: off
```

Rule settings accept a severity (`off`, `info`, `warning`, or `error`), a
`[severity, options]` pair, or an object with `severity`, `options`, and an
optional `message`. `message` replaces the diagnostic text for any rule, including
external rules, in both text and JSON output. Locations, severity, suggested
fixes, and other diagnostic fields are retained. Nested configs and path
overrides can replace the message; severity-only and options-only overrides
inherit it. Without `message`, the rule's original diagnostic text is used.

```yaml
ruleModules: ["@slop-lab/qg-rules-js"]
rules:
  package/allowed-name:
    severity: error
    message: "Publish packages as @slop-lab/qg or @slop-lab/qg-*; use @this-project/... for local packages."
    options:
      allowedPatterns: ["@slop-lab/qg(-.*)?", "@this-project/[^/]+"]
```

Omitted rules use their built-in enabled state, severity, and options.
`external/biome`, `external/prettier`, and `external/eslint` are off by default.
See [external tools](external-tools.md) for configuration, snapshot behavior,
and daemon/cache support.

## Planned capabilities

General workspace servers, MCP/HTTP transports, workspace registration,
`init`, `explain`, dynamic plugin loading, automatic fixes, SARIF/GitHub
output, output file flags, and warning thresholds are future design goals.
See [Architecture](architecture.md) and [Plugin Contract](plugin-contract.md) for future commands and options.

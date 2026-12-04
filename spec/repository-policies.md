<!-- akb-spec:format:v1 -->

# Repository policies

Review pending. Evidence and open questions are in [the review inventory](review-inventory.md).

<!-- akb-spec:v1:repo-readme -->
## Root readme requirement

`repo/require-readme` must require a file named `README.md` at the repository root. It must still report a missing readme in a changed scan with no readme change and must not accept a directory with that name.
<!-- /akb-spec:v1:repo-readme -->

<!-- akb-spec:v1:repo-gitattributes -->
## Root line-ending policy

`repo/require-gitattributes` must require a root `.gitattributes` file with an effective universal text and LF baseline. It must accept split declarations and file-specific exceptions but reject a later conflicting universal assignment.
<!-- /akb-spec:v1:repo-gitattributes -->

<!-- akb-spec:v1:repo-companion-files -->
## Required companion files

`files/required-companions` must require literal sibling filenames when a directory matches its configured presence condition. It must reject empty filename lists, path separators, glob characters, and `.` or `..` requirements. Changed scans must consider deletion and rename origins. Staged scans must evaluate trigger and required files from the index. Report each missing path once even when multiple policies require it.
<!-- /akb-spec:v1:repo-companion-files -->

<!-- akb-spec:v1:git-lone-placeholder -->
## Lone Git placeholders

`gitkeep/no-lone-gitkeep` must report a directory containing only the placeholder entry and must not report a directory containing a real file. Affected directories include both parents of a rename.
<!-- /akb-spec:v1:git-lone-placeholder -->

<!-- akb-spec:v1:git-ignored-tracked -->
## Ignored tracked files

`git/no-ignored-tracked-files` must report tracked files matched by standard Git ignore rules, honor explicit exceptions for intentional tracking, and surface Git invocation failures.
<!-- /akb-spec:v1:git-ignored-tracked -->

<!-- akb-spec:v1:git-local-files -->
## Tracked local state

`git/no-tracked-local-files` must report tracked paths under directories named `.local` at any depth. This is a path policy, not a scan of file contents.
<!-- /akb-spec:v1:git-local-files -->

<!-- akb-spec:v1:git-ignore-placement -->
## Ignore pattern placement

`git/no-nested-gitignore-patterns` must suggest a more local ignore file for applicable nested patterns without changing their scope or negation. Changed scans must consider an ignore file's rename destination but not deleted or unchanged ignore files.
<!-- /akb-spec:v1:git-ignore-placement -->

<!-- akb-spec:v1:js-package-names -->
## JS package name allowlist

The optional `package/allowed-name` rule must check package names in selected root and nested manifests against whole-name patterns and report malformed manifests. It must honor per-path policy and generated-file exclusions.
<!-- /akb-spec:v1:js-package-names -->

<!-- akb-spec:v1:js-type-check-directive -->
## JS type checking directive

`js/require-ts-check` must inspect `.js`, `.jsx`, `.mjs`, and `.cjs` by default. A file selected by a valid config with effective `checkJs` does not need a directive. The last leading line directive takes precedence: `@ts-nocheck` fails even with project coverage. A shebang, blank lines, and license comments may precede a directive; a string, block comment, or comment after code cannot supply it. A staged scan must use indexed contents and configs.
<!-- /akb-spec:v1:js-type-check-directive -->

<!-- akb-spec:v1:js-test-fixture-copy -->
## Broad test fixture copies

`test/no-directory-fixture-copy` must report calls to `createFixtureFromDirectory` in selected tests, including named aliases and namespace calls. It also reports recognized Node `fs` and `fs/promises` `cp` and `cpSync` calls with literal recursive options. It ignores comments, plain strings, and focused inline fixtures. Calls inside a template expression remain code and must be checked.
<!-- /akb-spec:v1:js-test-fixture-copy -->

<!-- akb-spec:v1:js-competing-lockfile -->
## Competing package manager lockfile

`package-manager/no-npm-lock-with-pnpm` must report a `package-lock.json` alongside a `pnpm-workspace.yaml` at any workspace root. Changed mode must run this check for relevant workspace or lockfile changes, not unrelated edits.
<!-- /akb-spec:v1:js-competing-lockfile -->

<!-- akb-spec:v1:js-pnpm-lockfile -->
## pnpm lockfile integrity

`pnpm/lockfile-is-current` must compare exact text against the lockfile emitted by `pnpm install --lockfile-only --ignore-scripts` from each selected workspace directory inside a temporary repository snapshot. In changed mode, a lockfile, workspace manifest, package manifest in the nearest workspace, or configured patch change must trigger validation. The original working-tree lockfile must not be rewritten.
<!-- /akb-spec:v1:js-pnpm-lockfile -->

<!-- akb-spec:v1:repo-public-package -->
## Public workspace package metadata

The repository provider must require each selected manifest to have the configured package name, a nonempty version string, and public package access. The CLI package uses the base prefix; other packages append their directory name. The manifest's license and Node engine requirement must match the root manifest.
<!-- /akb-spec:v1:repo-public-package -->

<!-- akb-spec:v1:repo-build-cleanup -->
## Workspace build cleanup

Workspace build preparation must remove `dist` under current and former direct package directories, preserving source, manifests, other package data, and TypeScript build state.
<!-- /akb-spec:v1:repo-build-cleanup -->

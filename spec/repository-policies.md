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

The opt-in companion rule must require configured sibling files when a directory meets its trigger conditions. It must reject requirements outside the directory. Changed scans must consider deletions and rename origins, and staged scans must evaluate triggers and files from the index.
<!-- /akb-spec:v1:repo-companion-files -->

<!-- akb-spec:v1:git-lone-placeholder -->
## Lone Git placeholders

`gitkeep/no-lone-gitkeep` must report a directory whose only file is `.gitkeep` and not report a directory with a real file. Affected directories include both parents of a rename.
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

`js/require-ts-check` must require an effective `@ts-check` header in selected JS files. It must not accept an annotation in a string or a body comment. For staged scans it must inspect the indexed header rather than a working-tree correction.
<!-- /akb-spec:v1:js-type-check-directive -->

<!-- akb-spec:v1:js-test-fixture-copy -->
## Broad test fixture copies

`test/no-directory-fixture-copy` must report supported directory-copy calls in selected JS and TypeScript tests while ignoring comments, strings, and focused inline fixtures. The check must recognize supported aliased and namespace imports.
<!-- /akb-spec:v1:js-test-fixture-copy -->

<!-- akb-spec:v1:js-competing-lockfile -->
## Competing package manager lockfile

`package-manager/no-npm-lock-with-pnpm` must report a root npm lockfile when a pnpm workspace is present. Changed mode must run this check for relevant workspace or lockfile changes, not unrelated edits.
<!-- /akb-spec:v1:js-competing-lockfile -->

<!-- akb-spec:v1:js-pnpm-lockfile -->
## pnpm lockfile integrity

`pnpm/lockfile-is-current` must compare the selected lockfile against pnpm's result from a temporary copy of the workspace inputs with lifecycle scripts disabled. In staged mode it must use snapshot manifests and lockfiles. Validation must not rewrite the project's lockfile.
<!-- /akb-spec:v1:js-pnpm-lockfile -->

<!-- akb-spec:v1:repo-public-package -->
## Public workspace package metadata

The repository provider must check public package naming, version presence, public access, and license and Node engine alignment with the root manifest. Internal dependencies must use exact versions and refer to matching workspace manifests, but their versions need not match the current workspace package versions. A relevant manifest change must recheck otherwise unchanged dependent manifests.
<!-- /akb-spec:v1:repo-public-package -->

<!-- akb-spec:v1:repo-build-cleanup -->
## Workspace build cleanup

Repository build preparation must remove current and orphaned package build outputs while preserving source and package data. Workspace discovery must retain candidates with malformed manifests for validation but skip output-only remains of removed packages.
<!-- /akb-spec:v1:repo-build-cleanup -->

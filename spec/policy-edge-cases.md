<!-- akb-spec:format:v1 -->

# Repository and adapter edge cases

Review pending. Evidence and decisions: [review inventory](review-inventory.md).

<!-- akb-spec:v1:repo-companion-selection -->
## Companion directory selection

The companion rule must consider the root and the parent chain of each old or new changed path. A full scan must traverse repository directories. Skip paths under ignored directory components during selection. Match `directories` globs against the repository-relative directory, resolve options at that directory, and then apply the required file's own enabled setting and severity before reporting it.
<!-- /akb-spec:v1:repo-companion-selection -->

<!-- akb-spec:v1:repo-attribute-baseline-values -->
## Universal attribute values

The repository attribute baseline must end with effective universal values `text=auto` and `eol=lf`. Universal `*`, `**`, and `**/*` declarations, including quoted forms, can provide those values. The final universal assignment for each attribute wins. File-specific entries do not establish or invalidate the baseline by themselves.
<!-- /akb-spec:v1:repo-attribute-baseline-values -->

<!-- akb-spec:v1:git-placeholder-eligibility -->
## Placeholder candidate eligibility

Lone placeholder checking must support a replacement `gitkeepName`; the default is `.gitkeep`. Ignore directories by exact component, with `.git` and `node_modules` ignored by default. Scan existing directories only. Its suggested deletion must target the selected placeholder and must not remove it during the check.
<!-- /akb-spec:v1:git-placeholder-eligibility -->

<!-- akb-spec:v1:git-ignore-fixed-prefix -->
## Ignore suggestion boundary

The nested ignore rule must suggest placement only when the pattern has at least two fixed directory components before its leaf or first wildcard directory. Keep one fixed directory in the new pattern, anchor the suggestion within the destination ignore file, and retain a leading negation. Do not move the ignore file or rewrite patterns during a scan.
<!-- /akb-spec:v1:git-ignore-fixed-prefix -->

<!-- akb-spec:v1:js-package-allowlist-boundaries -->
## Package allowlist boundaries

The package-name rule must test a nonempty string against complete regular expression patterns. An empty allowlist must reject every selected manifest name. An invalid regular expression must fail the rule; a missing, empty, or non-string name must produce a file diagnostic. Use only selected `package.json` files, including changed rename destinations.
<!-- /akb-spec:v1:js-package-allowlist-boundaries -->

<!-- akb-spec:v1:js-fixture-default-suffixes -->
## Fixture policy suffixes

The fixture-copy policy must select conventional `.test` and `.spec` files with JavaScript and TypeScript suffixes by default, with a replacement list allowed through `testFileSuffixes`. Changed mode must deduplicate affected paths before checking existence. Report a matched call at the callee name's one-based source position, not at its enclosing statement.
<!-- /akb-spec:v1:js-fixture-default-suffixes -->

<!-- akb-spec:v1:prettier-result-protocol -->
## Prettier result classification

For stdin checks, Prettier must run with `--check` and the explicit stdin file path. For full worktree batches, it must use `--list-different` and attribute reported filenames to the selected files. Exit 0 means no formatting diagnostic; exit 1 reports differences. Other exits must fail with tool output rather than cache a format result.
<!-- /akb-spec:v1:prettier-result-protocol -->

<!-- akb-spec:v1:cspell-issue-output -->
## Spelling issue fields

A selected CSpell issue must carry the word, flag status, and suggestions in diagnostic metadata. Preserve the library message when supplied; otherwise distinguish a flagged word from an unknown word. Compute the one-based line and UTF-16 column from the original text and use the reported length for the end column, falling back to the word's length.
<!-- /akb-spec:v1:cspell-issue-output -->

<!-- akb-spec:v1:stdin-argument-policy -->
## Stdin protocol argument rejection

The built-in stdin adapters must reject tool arguments that request writing, fixing, watching, tool-managed caching, file output, or replacement of the adapter's stdin and result protocol. Validate the extra tool arguments before executable discovery or a version probe. A rejected option must fail the rule rather than silently drop the flag.
<!-- /akb-spec:v1:stdin-argument-policy -->

<!-- akb-spec:v1:workspace-package-dependencies -->
## Workspace package dependency references

The repository package rule must require exact internal dependency versions and matching workspace manifest names without requiring the current dependency version to equal the requested one. Check regular, development, peer, and optional dependencies. Reject `workspace:` version strings. Root or workspace manifest changes must recheck selected manifests even when the dependent file itself is unchanged.
<!-- /akb-spec:v1:workspace-package-dependencies -->

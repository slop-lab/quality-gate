<!-- akb-spec:format:v1 -->

# CLI and hooks

Review pending. Evidence and open questions are in [the review inventory](review-inventory.md).

<!-- akb-spec:v1:cli-check-result -->
## Check command and result

Running `qg` without a command must act as `qg check`. Check output must support human-readable and JSON formats. A check must exit 0 when there are no error diagnostics and 1 when there is at least one. An uncaught command or execution error must exit 2.
<!-- /akb-spec:v1:cli-check-result -->

<!-- akb-spec:v1:scan-staged -->
## Staged scan

In changed mode with staged selection, QG must obtain affected paths from the Git index diff and read rule inputs from the index, not from unstaged edits. The CLI selects staged inputs by default unless a selection flag changes them.
<!-- /akb-spec:v1:scan-staged -->

<!-- akb-spec:v1:scan-full -->
## Full scan

`qg check --full` must run applicable rules against the workspace without requiring a Git change list. An unstaged file edit is visible to rules that read that file.
<!-- /akb-spec:v1:scan-full -->

<!-- akb-spec:v1:scan-git-diff -->
## Git change selection

The default Git change provider must use an index-to-working-tree diff for working-tree selection and a three-dot diff for ref selection. A rename record must include both paths and its similarity score; Git paths containing tabs, newlines, or Unicode must not be split or unquoted incorrectly.
<!-- /akb-spec:v1:scan-git-diff -->

<!-- akb-spec:v1:cli-rule-catalog -->
## Rule catalog

`qg rules` must list the metadata of loaded rules without executing them. `--format json` must return a metadata array, including loaded rules that are disabled by default.
<!-- /akb-spec:v1:cli-rule-catalog -->

<!-- akb-spec:v1:hook-install -->
## Hook installation safety

`qg hooks install` must respect Git's hook path and be safe to repeat. It must not replace an existing unmanaged hook without `--force`; when forced, it must back up that hook before replacement. A packaged local install must use a stable dependency path rather than a versioned package store path.
<!-- /akb-spec:v1:hook-install -->

<!-- akb-spec:v1:hook-startup-policy -->
## Hook setup policy

Under the default `check` policy, CLI setup must report an absent or stale hook as a warning outside rule results. The `auto` policy must install or refresh the managed hook without replacing a custom hook. `off` must skip setup without disabling checks.
<!-- /akb-spec:v1:hook-startup-policy -->

<!-- akb-spec:v1:hook-pre-commit -->
## Pre-commit execution

`qg run-hook pre-commit` must use staged changed rules and run both shared checks and configured pre-commit-only checks. It must reject `--rules-only`; pre-commit-only checks must not run during a normal check.
<!-- /akb-spec:v1:hook-pre-commit -->

<!-- akb-spec:v1:cli-daemon -->
## Project daemon lifecycle

The optional daemon must serve rule checks through a project-specific local endpoint. Projects must be able to start and stop their daemons independently. A check must use local execution when no daemon response is available. Shared command and test checks must execute on the client side, not again in the daemon.
<!-- /akb-spec:v1:cli-daemon -->

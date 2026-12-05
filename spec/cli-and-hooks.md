# CLI and hooks

Review pending. Evidence and open questions are in [the review inventory](review-inventory.md).

## Check command and result

Running `qg` without a command must act as `qg check`. A check must exit 0 when there are no error diagnostics and 1 when there is at least one. An uncaught command or execution error must exit 2.

## Staged scan

For staged changed selection, the default Git provider must compute affected paths from the index diff and use the index for reads through the scan filesystem. The CLI selects staged inputs by default unless a selection flag changes them.

## Full scan

`qg check --full` must run applicable rules against the workspace without requiring a Git change list. An unstaged file edit is visible to rules that read that file.

## Git change selection

The default Git change provider must use an index-to-working-tree diff for working-tree selection, or a three-dot diff for ref selection. Its NUL-delimited output must preserve tabs, newlines, and Unicode in paths.

## Rule catalog

`qg rules` must list the metadata of loaded rules without executing them. `--format json` must return a metadata array, including loaded rules that are disabled by default.

## Hook installation safety

`qg hooks install` must respect Git's hook path and be safe to repeat. It must not replace an existing unmanaged hook without `--force`; when forced, it must back up that hook before replacement. A packaged local install must use a stable dependency path rather than a versioned package store path.

## Hook setup policy

Under the default `check` policy, CLI setup must report an absent or stale hook as a warning outside rule results. The `auto` policy must install or refresh the managed hook without replacing a custom hook. `off` must skip setup without disabling checks.

## Pre-commit execution

`qg run-hook pre-commit` must use staged changed rules and run both shared checks and configured pre-commit-only checks. It must reject `--rules-only`; pre-commit-only checks must not run during a normal check.

## Project daemon lifecycle

The optional daemon must serve rule checks over a Unix socket under the project's `.local/cache/qg` directory or a project-specific named pipe on Windows. A check must use local execution when no daemon response is available, but surface a daemon-reported error without falling back. Shared checks must run on the client, not in the daemon.

<!-- akb-spec:format:v1 -->

# CLI selection and local services

Review pending. Evidence and decisions: [review inventory](review-inventory.md).

<!-- akb-spec:v1:cli-argument-errors -->
## Command argument errors

`qg` must reject an unknown ordinary command or flag, an absent flag value or one starting with `-`, and an output format other than `stylish` or `json`. It must print the error to stderr and exit 2. `help`, `-h`, and `--help` on the ordinary command path print help without running setup or checks.
<!-- /akb-spec:v1:cli-argument-errors -->

<!-- akb-spec:v1:cli-stylish-output -->
## Human check output

The default `stylish` format must print one summary per diagnostic with uppercase severity, optional path, message, and rule ID. For `checks/` failures only, it must follow that summary with trimmed stdout, stderr, and execution error in that order, omitting empty entries. It must print `PASS` even with warnings if there are no errors.
<!-- /akb-spec:v1:cli-stylish-output -->

<!-- akb-spec:v1:cli-json-output -->
## JSON check output

`qg check --format json` must write the result object with `mode`, `changes`, and `diagnostics` to stdout as pretty JSON. Hook setup warnings must remain on stderr and must not affect the result or its exit code.
<!-- /akb-spec:v1:cli-json-output -->

<!-- akb-spec:v1:scan-mode-precedence -->
## Scan mode precedence

An explicit mode overrides `scan.defaultMode`; with neither, use changed. `--staged` sets changed mode and clears working-tree selection. `--changed` disables staged selection without clearing a working-tree diff. `--working-tree` selects unstaged tracked paths. Without staged or working-tree selection, use `--base` before `scan.base`, and `--head` for the head. Each absent ref defaults to `HEAD`.
<!-- /akb-spec:v1:scan-mode-precedence -->

<!-- akb-spec:v1:git-change-status -->
## Change records

The Git provider must emit Git name-status records in their original order. Added, modified, deleted, renamed, copied, type-changed, and unmerged statuses must be distinct, with unrecognized statuses mapped to unknown. A rename or copy must expose its destination as `path` and its origin as `oldPath`, with the numeric similarity when present in the Git record.
<!-- /akb-spec:v1:git-change-status -->

<!-- akb-spec:v1:hook-script-invocation -->
## Managed hook invocation

The generated pre-commit hook must enter the Git top-level directory and replace itself with `node <entry> run-hook pre-commit`, quoting the executable path as one shell argument. On install the hook must get mode `0755`; installation must fail for a non-file hook path even when forced.
<!-- /akb-spec:v1:hook-script-invocation -->

<!-- akb-spec:v1:hook-stale-detection -->
## Managed hook freshness

Startup inspection must treat a missing script, unexpected script contents, or missing CLI entry file as a setup issue. On non-Windows hosts it must also consider a script without any executable mode bit stale. Outside a Git worktree, the absence of a hook must not produce a setup issue.
<!-- /akb-spec:v1:hook-stale-detection -->

<!-- akb-spec:v1:daemon-wire-protocol -->
## Daemon request framing

The daemon client must send a UTF-8 JSON request terminated by LF. The server must handle only the first frame per connection and end the connection with a single JSON response. A successful `ping` or `stop` returns code 0 with the current generation. An exception while handling a frame returns code 2 with an error string.
<!-- /akb-spec:v1:daemon-wire-protocol -->

<!-- akb-spec:v1:daemon-status-exit -->
## Daemon control status

`qg daemon` defaults to status. `status` must report whether the project endpoint answered and return 0 on a response or 1 without one. `stop` must send a shutdown request, report `OK` on a response, and return 1 when the daemon is unavailable. Closing the server must release its watchers and Unix socket.
<!-- /akb-spec:v1:daemon-status-exit -->

<!-- akb-spec:v1:daemon-watch-generation -->
## Daemon generation reporting

A newly started daemon must report generation 0 before observed changes. It must increment the generation on watcher events from discovered workspace directories and the Git index when watchable. Initial discovery must skip `.git`, `.local`, `dist`, and `node_modules` subtrees and tolerate a directory that disappears while walking. Generation is an observation counter, not a cache key or a guarantee that all changes were observed.
<!-- /akb-spec:v1:daemon-watch-generation -->

# Rule and runner defect review

Ticket 356. Baseline: `f3a5554`, the latest commit on the enrolled checkout's
`origin/main`. The [specification inventory](../spec/review-inventory.md) remains
unapproved. This record describes the observed behavior and the changes, not a
specification decision.

## Reproduced and fixed

| Severity | Location | Condition and effect before the fix | Change and regression evidence |
| --- | --- | --- | --- |
| High | [Host process](../packages/core/src/process.ts) | A child handled the termination signal and later exited zero. A 500 ms deadline returned a successful result after about 1.54 s; a child that never exited could block the run. | Timeout now uses a noncatchable signal for the direct child. [Process test](../packages/core/src/process.test.ts) expects timeout rejection even when the child handles the normal termination signal. |
| High | [Staged filesystem](../packages/core/src/git.ts) | Directory queries could interpret path patterns, accept a tracked file as a directory, or clip the first character of a child name after a trailing slash. Nearby rules could inspect the wrong entries. | Literal directory prefixes. [Git fixture](../packages/core/src/git.test.ts) covers bracket names, unrelated directories, trailing slashes, and file versus directory lookup. |
| High | [Rule cache](../packages/core/src/cache.ts) | Distinct rule IDs collapsed to one file name. Writing or clearing one namespace changed the other namespace. | Hash the complete ID for both operations. [Cache test](../packages/core/src/cache.test.ts) reads both namespaces back independently. Old cache files are not reused or migrated. |
| High | [Check runner](../packages/check-runner/src/checks.ts) | A cache store failed while opening a namespace. The runner reported a check error without running the suite. | Treat namespace acquisition failure as a miss. [Check test](../packages/check-runner/src/checks.test.ts) checks that the actual failure output is returned. |
| Medium | [File limits](../packages/rules-files/src/limits.ts) | Passing 150,000 diagnostics as function arguments overflowed the stack and aborted the scan. | Append each result in order without argument expansion. [Limit test](../packages/rules-files/src/limits.test.ts) verifies the count and every source position. |
| Medium | [Markdown table rules](../packages/rules-files/src/markdown-table-style.ts) | A single table with 150,000 violations hit the same call limit and aborted the scan. | Append results in order. [Table test](../packages/rules-files/src/markdown-table-style.test.ts) verifies every row position. |
| Medium | [Strict reference parsing](../packages/rules-files/src/document-references.ts) | Each occurrence scanned and split the document prefix again. An unchanged target repeated 32,000 times took about 29 s even with filesystem lookup replaced by a constant result. | Advance line and comment offsets through the document once. [Reference test](../packages/rules-files/src/document-references.test.ts) covers multiple occurrences, line breaks, comment boundaries, and same-line suppression. |
| Low | [Package name policy](../packages/rules-js/src/package-name.ts) | A read error was swallowed and reported as malformed JSON, even if the manifest was valid. | Read outside the parse error handler. [Manifest test](../packages/rules-js/src/package-name.test.ts) distinguishes the original read error from syntax errors. |

Reference timing used a changed scan, an in-memory filesystem, and the same
repeated valid reference in each timed run. One timing per size; these are local
measurements, not test thresholds.

| Occurrences | Before | After |
| --- | ---: | ---: |
| 1,000 | 49 ms | 2 ms |
| 8,000 | 1,548 ms | 5 ms |
| 32,000 | 28,594 ms | 39 ms |

## Left unchanged

| Severity | Area | Condition and possible effect | Status and evidence |
| --- | --- | --- | --- |
| High | Snapshot and trust | Staged rules read the index, while check commands and configuration can read the working tree. A ref change list can also be checked against newer file contents. | Not changed. Existing inventory questions Q1, Q2, Q4, and Q8 cover snapshot and trust guarantees, including symbolic links and submodules. |
| High | Daemon lifecycle | Repeated starts or an unresponsive connection can interfere with a scan. A direct-child timeout does not guarantee descendant cleanup. | Not changed. See Q10 and the [daemon](../packages/cli/src/daemon.ts). A daemon protocol or process-tree policy needs an explicit contract. |
| High | Diagnostic privacy | Failing tools control their output, and the runner keeps details in diagnostics. There is no defined redaction contract. | Not changed. See Q12; no real secrets were used in the review. |
| Medium | Cache restart and concurrency | Retained handles can read old values after another handle writes or clears a namespace. Concurrent writers in different processes are not serialized. | The stale read was reproduced with two handles; freshness and cross-process guarantees are open under Q7 and Q11. No cache format bridge was added. |
| Medium | Cache input identity | Plugin fingerprint fields can share the same concatenated bytes, and duplicate check names can share diagnostic and cache namespaces. | No change to these public contracts. See Q18 and Q21. |
| Medium | Package manager checks | The shadow workspace copies more than manifests. The external comparison has no rule-specific deadline. | Not changed. Q14 leaves the input and execution budgets open. |
| Medium | Option and syntax boundaries | Malformed configuration shorthands can reach rule resolution. Mixed table numbering and fixture call matching still have unresolved policy choices. | No speculative changes. See Q9, Q16, Q17, and Q20. |

The review also traced rule ordering and partial failures, change triggers, file
presence, generated paths, suppression, adapter results, and fixture and shadow
cleanup. No additional independent defect was confirmed in ordering, generated
path precedence, or cleanup of ordinary fixture and shadow failure paths. No
wall-clock or time zone calculation affects rule selection; no time zone or
calendar defect was found. Platform-specific process behavior outside Linux was
not exercised locally.

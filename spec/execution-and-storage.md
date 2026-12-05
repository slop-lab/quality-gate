# Execution and storage

Review pending. Evidence and open questions are in [the review inventory](review-inventory.md).

## Embedded quality gate runner

`runQualityGate` must return the resolved mode, change list, and diagnostics from the supplied rules and configuration. In full mode the change list must be empty and the change provider must not be called.

## Diagnostic resolution

Core must apply configured messages and severity to rule diagnostics, including per-path settings, without discarding diagnostic details. Rules that opt to preserve diagnostic severity must keep levels below the configured cap. Disabled path diagnostics must not appear in results.

## Host process execution

The default process provider must run the supplied executable with its argument list, forward stdin, and merge explicit environment values with the host environment. It must return tool exit codes and output while distinguishing spawn failures and timeouts from normal tool exits.

## Dependency-triggered rechecks

Rules using the recheck helper must evaluate all existing candidates in full mode. In changed mode they must expand the candidate set when a trigger matches a current or old path, and must otherwise stay incremental. Triggers may be asynchronous.

## File presence discovery

Nearby discovery must select the nearest matching marker on the scan filesystem and reject search paths that escape the project root. It must not report directory entries as matching marker files.

## Generated artifact selection

Rules that exclude generated inputs must honor the shared registry of built-in paths, configured patterns, and rule or caller contributions. Source exceptions and per-rule opt-in must allow intentional checks. Targeted policies such as reference target lookup and package manager integrity must not lose visibility solely because an input is classified as generated.

## Persistent rule caches

The JSON cache store must persist JSON values by key across store instances and use a separate file for each ordinary rule namespace. A missing cache file must be treated as empty.

## Plugin change tracking

`pluginFingerprint` must depend on plugin identity, version, configuration, and order. It must reject incomplete and duplicate plugin identities.

## Diagnostic suppression scope

A suppressible diagnostic with a document location may be suppressed for the preceding word, its line, the next line, or a matched begin/end range. Suppressions must be evaluated against the selected snapshot and must not silence unrelated positions or diagnostics that explicitly disallow suppression.

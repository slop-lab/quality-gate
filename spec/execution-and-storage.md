<!-- akb-spec:format:v1 -->

# Execution and storage

Review pending. Evidence and open questions are in [the review inventory](review-inventory.md).

<!-- akb-spec:v1:api-quality-gate-runner -->
## Embedded quality gate runner

`runQualityGate` must accept rules and configuration plus optional filesystem, change, process, and cache providers. It must return the resolved mode, change list, and diagnostics. Full scans must not ask the change provider for a change list.
<!-- /akb-spec:v1:api-quality-gate-runner -->

<!-- akb-spec:v1:api-diagnostics -->
## Diagnostic resolution

Core must apply configured messages and severity to rule diagnostics, including per-path settings, without discarding diagnostic details. Rules that opt to preserve diagnostic severity must keep levels below the configured cap. Disabled path diagnostics must not appear in results.
<!-- /akb-spec:v1:api-diagnostics -->

<!-- akb-spec:v1:api-process -->
## Host process execution

The default process provider must run the supplied executable with its argument list, forward stdin, and merge explicit environment values with the host environment. It must return tool exit codes and output while distinguishing spawn failures and timeouts from normal tool exits.
<!-- /akb-spec:v1:api-process -->

<!-- akb-spec:v1:execution-recheck -->
## Dependency-triggered rechecks

Rules using the recheck helper must evaluate all existing candidates in full mode. In changed mode they must expand the candidate set when a trigger matches a current or old path, and must otherwise stay incremental. Triggers may be asynchronous.
<!-- /akb-spec:v1:execution-recheck -->

<!-- akb-spec:v1:execution-discovery -->
## File presence discovery

Rules may gate execution on the presence or absence of files. Nearby discovery must select the nearest matching marker using the scan filesystem, reject paths outside the project, and refresh its view between scans.
<!-- /akb-spec:v1:execution-discovery -->

<!-- akb-spec:v1:data-generated-artifacts -->
## Generated artifact selection

Rules that exclude generated inputs must honor the shared registry of built-in paths, configured patterns, and rule or caller contributions. Source exceptions and per-rule opt-in must allow intentional checks. Targeted policies such as reference target lookup and package manager integrity must not lose visibility solely because an input is classified as generated.
<!-- /akb-spec:v1:data-generated-artifacts -->

<!-- akb-spec:v1:data-rule-cache -->
## Persistent rule caches

The JSON cache store must persist values across store instances and keep rule namespaces separate. Concurrent writes in one process must publish complete JSON. `qg cache clear --rule <rule-id>` must clear that rule's project-local cache without clearing other rule caches.
<!-- /akb-spec:v1:data-rule-cache -->

<!-- akb-spec:v1:data-plugin-fingerprints -->
## Plugin change tracking

`pluginFingerprint` must depend on plugin identity, version, configuration, and order. It must reject incomplete and duplicate plugin identities. A source reference rule must invalidate cached occurrences when its extractor plugin set changes.
<!-- /akb-spec:v1:data-plugin-fingerprints -->

<!-- akb-spec:v1:execution-suppression -->
## Diagnostic suppression scope

A suppressible diagnostic with a document location may be suppressed for the preceding word, its line, the next line, or a matched begin/end range. Suppressions must be evaluated against the selected snapshot and must not silence unrelated positions or diagnostics that explicitly disallow suppression.
<!-- /akb-spec:v1:execution-suppression -->

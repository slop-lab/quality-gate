<!-- akb-spec:format:v1 -->

# Runtime and configuration edge cases

Review pending. Evidence and decisions: [review inventory](review-inventory.md).

<!-- akb-spec:v1:presence-condition-logic -->
## File presence condition logic

`NearbyFileDiscovery.matches` must require matches for all `allOf` patterns, at least one `anyOf` pattern when supplied, and no matches for `noneOf`. An empty `anyOf` must fail. Search the current directory by default, or combine matches across that directory and each ancestor up to the root for `search: ancestors`. Patterns match filenames, not the relative directory path.
<!-- /akb-spec:v1:presence-condition-logic -->

<!-- akb-spec:v1:presence-condition-validation -->
## File presence condition validation

Reject non-object conditions, unknown fields, and search modes other than `directory` or `ancestors`. Require arrays of nonempty filename globs, with no `.`, `..`, separators, colon, or NUL. Reject an absolute search directory or one containing backslash, colon, or a `..` segment before filesystem discovery.
<!-- /akb-spec:v1:presence-condition-validation -->

<!-- akb-spec:v1:presence-nearest-order -->
## Nearest match result

`NearbyFileDiscovery.findNearest` must search from the supplied directory to the root and return only the first directory containing matches, with all matching file paths from that directory sorted by name. Return `undefined` when none match. Cache the listing operation once per directory for both presence methods within one discovery instance.
<!-- /akb-spec:v1:presence-nearest-order -->

<!-- akb-spec:v1:recheck-trigger-order -->
## Recheck trigger order

A full scan must request all candidates without invoking triggers. In changed mode, validate trigger identities before calling any trigger. Await triggers in supplied order and stop at the first true result. If none match, stay incremental. A rejected trigger must fail the rule rather than silently reduce the candidate set.
<!-- /akb-spec:v1:recheck-trigger-order -->

<!-- akb-spec:v1:suppression-diagnostic-offset -->
## Suppression position boundaries

Evaluate suppression using the diagnostic's start position and exact rule ID, with a missing column treated as column 1. Ranges must include their start and exclude their end. Accept CRLF, LF, and CR line boundaries. A next-line directive covers the line after the comment ends, not the line after its opening when the comment is multiline.
<!-- /akb-spec:v1:suppression-diagnostic-offset -->

<!-- akb-spec:v1:diagnostic-advice-only -->
## Suggested edits are advice

The runner and CLI check commands must report diagnostics, not apply `suggestedFix.edits`. A supplied `deleteFile` or `replaceText` suggestion may appear in JSON but must not mutate the checked file or staged index. This does not prohibit a configured external check from having its own side effects.
<!-- /akb-spec:v1:diagnostic-advice-only -->

<!-- akb-spec:v1:check-cache-input-validation -->
## Node cache input syntax

`cacheInputs`, when configured for `node-test`, must be a string array of project-relative globs. Reject a blank entry, an absolute or parent path, backslash, colon, or NUL. An empty array is valid and opts into fingerprinting the suite and built-in inputs without adding project globs.
<!-- /akb-spec:v1:check-cache-input-validation -->

<!-- akb-spec:v1:provider-request-dispatch -->
## Provider request dispatch

`createRuleProvider` must reject duplicate rule IDs when constructed, return metadata in supplied order, and dispatch execution by the exact requested ID. A request for an unknown ID must fail without calling any rule. Pass the supplied request data and host services to the selected rule without rerunning discovery or path resolution.
<!-- /akb-spec:v1:provider-request-dispatch -->

<!-- akb-spec:v1:generated-contribution-order -->
## Generated contributions before rules

The runner must register all rules' static artifact definitions and caller contributions before checking rule eligibility. A contribution from a disabled rule must still apply. A content rule marked to ignore generated inputs must suppress a generated-path result unless that path's resolved options explicitly opt in, even if the rule itself emitted a diagnostic.
<!-- /akb-spec:v1:generated-contribution-order -->

<!-- akb-spec:v1:cli-rule-catalog-text -->
## Human rule catalog

The text catalog must show each loaded rule's ID, metadata default severity or `off` for a disabled default, and description in registration order. The text label is a rule default, not the effective severity for the root or for a particular file.
<!-- /akb-spec:v1:cli-rule-catalog-text -->

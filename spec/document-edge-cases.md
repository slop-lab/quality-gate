<!-- akb-spec:format:v1 -->

# Document and layout edge cases

Review pending. Evidence and decisions: [review inventory](review-inventory.md).

<!-- akb-spec:v1:document-policy-selection -->
## Markdown policy file selection

Character, table, and suppression reason policies must select `.md`, `.markdown`, and `.mdx` by default, case-insensitively. Explicit extensions replace that list. Skip deleted and missing paths, matches of `ignoredPaths`, and paths with exact components `.git`, `.local`, `.qg`, `node_modules`, or `dist`. A changed scan must visit each destination at most once.
<!-- /akb-spec:v1:document-policy-selection -->

<!-- akb-spec:v1:document-reference-style-selection -->
## Document reference style selection

`docs/valid-reference` must default to `markdown-links` and accept only that style or `slash-delimited`. Its default source suffixes must be `.md`, `.mdx`, `.txt`, `.adoc`, and `.rst`. Validate the selected style on an enabled existing source with a matching suffix; an unsupported style must raise an execution error rather than return a clean result.
<!-- /akb-spec:v1:document-reference-style-selection -->

<!-- akb-spec:v1:markdown-definition-resolution -->
## Markdown reference definitions

Markdown extraction must bind reference-form links and images to the first parsed definition with the same case-insensitive identifier. A definition on its own must not be a reference occurrence. Visit links and images in document order and use the starting line and column of each parsed occurrence. Slash-delimited prose, comments, and code examples are not Markdown references.
<!-- /akb-spec:v1:markdown-definition-resolution -->

<!-- akb-spec:v1:source-comment-location -->
## Slash comment reference spans

The built-in extractor recognizes `//`, `///`, `//!`, and for supported hash-comment extensions `#`, after optional leading whitespace. It ignores shebangs and trailing comments and resolves each matching line independently. Its occurrence span points to the destination text when located and includes the comment prefix in the one-based column calculation. A supplied `extensions` array replaces the default case-insensitive suffix filter.
<!-- /akb-spec:v1:source-comment-location -->

<!-- akb-spec:v1:markdown-pipe-boundaries -->
## Markdown table boundaries

Table rules must require a header with at least two cells and the same number of delimiter cells, each made of one or more hyphens with optional edge colons. Pipes preceded by an odd number of backslashes or inside a backtick code span must not separate cells. Treat outer pipes as optional and skip fenced lines and lines beginning with four spaces or a tab.
<!-- /akb-spec:v1:markdown-pipe-boundaries -->

<!-- akb-spec:v1:markdown-padding-width -->
## Markdown table alignment width

An ordinary cell may use up to one padding character per side; an empty cell may use up to two. More padding must use spaces and match the delimiter width and alignment on that side. Width must use display columns rather than UTF-16 length. For centered content, assign the smaller share of an odd extra width to the left. Report only the excess columns, separately for each side.
<!-- /akb-spec:v1:markdown-padding-width -->

<!-- akb-spec:v1:markdown-number-column-selection -->
## Markdown row label selection

The row-number rule must recognize a first-column heading of `#`, `No`, `No.`, `Number`, `Order`, or `Row` after trimming and ignoring case. Its diagnostics must point to the digit text, not the surrounding cell padding. A numeric measurement column with a different heading is not subject to this rule.
<!-- /akb-spec:v1:markdown-number-column-selection -->

<!-- akb-spec:v1:directory-count-filtering -->
## Direct count eligibility

The directory-count rule must count only direct entries of type `file` and must exclude paths matched by `ignoredPaths` and generated files unless `includeGenerated` is enabled. A local directory skip or `off` setting must not stop full traversal of its children; a globally ignored directory component must prune traversal. Count diagnostics must carry `pathKind: directory` and the observed `fileCount`.
<!-- /akb-spec:v1:directory-count-filtering -->

<!-- akb-spec:v1:directory-count-threshold-validation -->
## Direct count threshold boundaries

A selected directory's warning and error limits must each be safe nonnegative integers or the rule must fail. A count equal to the warning limit is not a warning at that boundary. A count equal to the error limit is not an error at that boundary; it may still be a warning. Evaluate the error threshold first, then apply the configured severity cap to the result.
<!-- /akb-spec:v1:directory-count-threshold-validation -->

<!-- akb-spec:v1:directory-inventory-entry-exemptions -->
## Directory inventory exemptions

`docs/directory-md-policy` must not require an inventory to list itself, even when untracked. Ignore patterns match repository-relative paths; a trailing slash extends the ignore to contents below that directory. A visible, ignored path may satisfy an existing inventory pattern, while omission of that ignored path must not produce a missing-entry error.
<!-- /akb-spec:v1:directory-inventory-entry-exemptions -->

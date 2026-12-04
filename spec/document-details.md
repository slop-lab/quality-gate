<!-- akb-spec:format:v1 -->

# Document and file policy details

Review pending. Evidence and decisions: [review inventory](review-inventory.md).

<!-- akb-spec:v1:files-limit-eligibility -->
## File limit eligibility

File limits must skip missing and deleted files, honor resolved ignore settings, and traverse real file entries outside the default `.git`, `.local`, `.qg`, `node_modules`, and `dist` directories. Generated inputs are excluded unless opted in. An explicit threshold must be a safe nonnegative integer; equality alone must not emit a diagnostic.
<!-- /akb-spec:v1:files-limit-eligibility -->

<!-- akb-spec:v1:files-text-measurement -->
## Text limit measurements

The two text limits must skip a file if its first 8,000 bytes contain NUL. The line-length rule counts Unicode code points and splits LF and CRLF lines. It reports at the first position beyond the limit, except for qualifying Markdown tables and URLs or unchanged overlong line occurrences in an explicitly pinned baseline. The byte rule must still measure binary files.
<!-- /akb-spec:v1:files-text-measurement -->

<!-- akb-spec:v1:docs-reference-targets -->
## Local reference targets

Markdown references with a URI scheme, protocol-relative references, and fragment-only references must be skipped. For local references, strip query and fragment before percent decoding, use literal text when decoding fails, and resolve a leading slash from the project root or a relative path from the containing document. An upward escape must fail lookup. This check tests target existence, not fragment validity.
<!-- /akb-spec:v1:docs-reference-targets -->

<!-- akb-spec:v1:docs-strict-reference-mode -->
## Strict prose references

In `slash-delimited` mode, the document rule must validate matched paths from the project root and require a file, not a directory. It must skip matches inside HTML comments and a match followed on that line by the configured suppression comment. This mode must not apply Markdown link target decoding.
<!-- /akb-spec:v1:docs-strict-reference-mode -->

<!-- akb-spec:v1:reference-plugin-execution -->
## Reference extractor execution

`createValidFileReferenceRule` must invoke only plugins whose `supports` accepts the resolved path and options. It must run applicable extractors together, retain their declared order in the result, and keep the first occurrence of each identical reference and source span. A plugin failure must fail the rule instead of returning partial occurrences.
<!-- /akb-spec:v1:reference-plugin-execution -->

<!-- akb-spec:v1:reference-cache-validation -->
## Cached reference validation

The file reference cache must store parsed occurrences, not target existence. For unchanged cached source it must still resolve targets against the active filesystem. Missing target diagnostics from the plugin-based rule must carry the extractor ID and resolved target in metadata and use the occurrence's source span.
<!-- /akb-spec:v1:reference-cache-validation -->

<!-- akb-spec:v1:directory-document-sections -->
## Directory document sections

`parseDirectoryMd` must require an initial level-one title, a useful `Overview`, and `Files` at defined levels and positions. Only detailed mode also requires `Purpose`, `Rationale`, and `Responsibilities`. Optional `Integration Review` and `Implementation` share a slot before `Files`; `Details` may follow `Files`. Unknown, duplicate, or out-of-order headings are issues. A present section needs non-HTML content, except `Files` or an `Overview` with populated common subsections.
<!-- /akb-spec:v1:directory-document-sections -->

<!-- akb-spec:v1:directory-document-render -->
## Directory renderer views

`parseDirectoryMd(...).render()` must output the title and selected sections in source order without QG suppression comments. By default it omits both role sections, `Files`, and `Details`. A role selects only the matching role section; `details: true` includes `Files` and `Details`.
<!-- /akb-spec:v1:directory-document-render -->

<!-- akb-spec:v1:directory-entry-matching -->
## Directory inventory matching

A `Files` entry must be a single `-` bullet with an inline-code path or glob, a colon, and a description that is not blank. Patterns must be unique, relative slash paths with no empty, `.` or `..` component. Trailing slash patterns match directories and can cover descendants owned by this inventory. Report unmatched entries and uncovered paths; if parsing reports structural issues, omit coverage diagnostics for that document.
<!-- /akb-spec:v1:directory-entry-matching -->

<!-- akb-spec:v1:directory-untracked-reasons -->
## Directory untracked annotations

An untracked working-tree file covered only by a matching file entry requires a same-line `qg-suppress-line` comment naming `docs/directory-md-policy` and a reason that is not blank. Directory entries cover owned descendants without a reason, and the inventory itself is exempt even when untracked. Set the root rule's `trackedOnly` option to ignore untracked paths entirely. A reason comment grants only the untracked allowance, not blanket suppression of inventory errors.
<!-- /akb-spec:v1:directory-untracked-reasons -->

<!-- akb-spec:v1:suppression-range-pairing -->
## Suppression range pairs

A named closing directive must close the nearest open group for each listed rule, independently. An unnamed end must close all remaining rules in the last still-open group. A range starts after the opening comment and ends before the closing comment. Unclosed starts and unmatched ends must not suppress diagnostics.
<!-- /akb-spec:v1:suppression-range-pairing -->

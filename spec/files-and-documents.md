<!-- akb-spec:format:v1 -->

# Files and documents

Review pending. Evidence and open questions are in [the review inventory](review-inventory.md).

<!-- akb-spec:v1:files-byte-limit -->
## File byte limit

`files/max-bytes` must report an eligible file whose byte size exceeds the configured limit. The default limit is 1,000,000 bytes. Changed scans must restrict this check to changed files.
<!-- /akb-spec:v1:files-byte-limit -->

<!-- akb-spec:v1:files-line-length -->
## Line length limit

`files/max-line-length` must report text lines exceeding the configured limit, with a default of 500 characters. A directory override must be able to change the limit or disable the rule.
<!-- /akb-spec:v1:files-line-length -->

<!-- akb-spec:v1:files-line-count -->
## File line count

`files/max-lines` must warn above 500 lines and report an error above 1,000 by default, subject to configured thresholds and severity caps. It must not count the final line terminator as an extra line. Staged scans must count lines in index contents.
<!-- /akb-spec:v1:files-line-count -->

<!-- akb-spec:v1:files-directory-count -->
## Direct file count

`files/max-files-per-directory` must count direct eligible files, not descendants, and warn above 50 or report an error above 100 by default. Changed scans must revisit affected parents, including deletion and rename origins. Staged counts must use index entries.
<!-- /akb-spec:v1:files-directory-count -->

<!-- akb-spec:v1:files-allowed-names -->
## Filename allowlist

When enabled, `files/allowed-name` must report selected files whose complete basename does not match an allowed pattern. Empty allowlists must reject selected files; malformed patterns must fail with a configuration error.
<!-- /akb-spec:v1:files-allowed-names -->

<!-- akb-spec:v1:files-allowed-paths -->
## File path allowlist

When enabled, `files/allowed-path` must match the entire project-relative path. It must apply selection filters, ignores, path overrides, and configured diagnostic messages. Changed checks must skip deleted or missing files and check deduplicated destinations.
<!-- /akb-spec:v1:files-allowed-paths -->

<!-- akb-spec:v1:docs-local-references -->
## Local document references

`docs/valid-reference` must check local Markdown links, images, and reference links against the selected filesystem. A deletion or rename must recheck otherwise unchanged eligible documents even when their parsed occurrences are cached.
<!-- /akb-spec:v1:docs-local-references -->

<!-- akb-spec:v1:docs-source-references -->
## References in source comments

`source/valid-reference` must check local Markdown file references in supported whole-line source comments and recheck untouched source when a target is deleted. Custom extractors must be able to contribute reference occurrences through the rule API.
<!-- /akb-spec:v1:docs-source-references -->

<!-- akb-spec:v1:docs-directory-inventory -->
## Directory inventories

When enabled, `docs/directory-md-policy` must partition Git-visible paths by the nearest inventory. Staged scans must use index paths and contents. A full worktree scan must include untracked paths not excluded by Git and omit worktree deletions. Changed scans must recheck owners at both ends of a rename. Paths without a nearer inventory require a root inventory unless ignored.
<!-- /akb-spec:v1:docs-directory-inventory -->

<!-- akb-spec:v1:docs-allowed-characters -->
## Document character policy

`markdown/allowed-characters` must accept ASCII from U+0020 through U+007E plus tab, CR, and LF. The language and script allowances extend this to matching letters, marks, and numbers except default ignorable code points; explicit characters are allowed directly. Invalid language tags or scripts must fail configuration. Each disallowed code point must report its UTF-16 span.
<!-- /akb-spec:v1:docs-allowed-characters -->

<!-- akb-spec:v1:docs-table-padding -->
## Markdown table padding

`markdown/no-extra-table-cell-whitespace` must report redundant cell padding but allow padding that aligns cells as specified by the delimiter row. Fenced table examples must not be checked as tables.
<!-- /akb-spec:v1:docs-table-padding -->

<!-- akb-spec:v1:docs-table-row-numbers -->
## Markdown row numbers

`markdown/no-redundant-table-row-numbers` must report consecutive unsigned row labels in a first column identified as a row-number column. It must allow numeric data in a first column not identified as numbering.
<!-- /akb-spec:v1:docs-table-row-numbers -->

<!-- akb-spec:v1:docs-suppression-reasons -->
## Suppression reasons

`qg/require-suppression-reason` must report a missing reason on supported suppression starts in eligible documents. A missing-reason diagnostic must not be suppressible by the directive it reports; closing range directives do not require a reason.
<!-- /akb-spec:v1:docs-suppression-reasons -->

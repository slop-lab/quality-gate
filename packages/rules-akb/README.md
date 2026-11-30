# @slop-lab/qg-rules-akb

Opt-in checks for AKB managed Markdown v1 and its review inventory. This
package checks document structure and local evidence, not review decisions,
actor identities, or approvals. It requires Node.js 24 or later.

Load the package as a project rule module and explicitly enable its rule:

```yaml
ruleModules:
  - "@slop-lab/qg-rules-akb"
rules:
  akb/spec-documents:
    severity: warning
    options:
      maxBlockLines: 80
      maxBatchBlocks: 20
```

The rule is off unless configured. Set `error`, `warning`, `info`, or `off`
using normal QG rule settings. Its scope is the complete `spec/` tree and
`spec/review-inventory.md`. A changed scan with changes still checks the
complete spec tree because IDs are unique across documents and evidence
can be deleted outside `spec/`. Staged scans use Git index contents and
paths; full scans use the worktree. The selected filesystem provider also
checks evidence paths.

- Each `.md` document under `spec/` must start with the v1 format comment.
  Blocks use matching root Markdown control comments and globally unique IDs.
  Fenced examples and other non-control contexts do not declare blocks.
  Empty canonical bodies fail. `maxBlockLines` counts raw body lines, including
  blanks but excluding the two markers.
- `spec/review-inventory.md` starts with the same header but does not declare
  blocks. Its `Block inventory` table has one row per anchor. Use a backtick ID,
  a title linked to its spec document, and `P0`, `P1`, `P2`, or `P3` as plain
  text. Evidence is one or more comma-separated inline links to existing files
  within the project, relative to the inventory. URL fragments and queries are
  not part of file existence checks. Discussion text is not interpreted.
- The `Proposed review batches` table groups blocks by spec file. Each file
  with blocks has one row whose scope links to the file and whose count matches
  the actual number of blocks. `maxBatchBlocks` limits that actual count.
  Both limits are positive integers; the example above shows their defaults.

See the [runnable example](../../examples/akb/README.md) for the table schemas.
Diagnostics include a category in `metadata.code` and a line when one is known.

`parseManagedMarkdown` implements the AKB v1 single-document parse contract,
including canonical bodies, digests and original UTF-16 spans. It uses the
same Markdown parser version as the AKB package and reuses the supplied AKB
`packages/managed-markdown/test/golden-v1.json` unchanged. The plugin does not
import the private AKB package or implement approval snapshot comparisons.

A custom rule module can export `rules = [createAkbSpecRule(checkReferences)]`
in place of loading the stock module. The optional `CheckSourceReferences`
callback receives the QG snapshot context and the parsed anchor index. It can
return path, line and message diagnostics. The stock module does not interpret
any source-to-spec reference syntax.

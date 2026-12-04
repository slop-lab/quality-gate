# Package boundaries

The public packages in each release share one version and use exact internal pins. Package
boundaries follow coherent development domains, integrations and public library
roles. Individual rules and selections share their domain package.

| Package | Responsibility | Runtime dependencies |
| --- | --- | --- |
| `qg-core` | Rule runner, snapshots, providers and configuration types | Node.js only |
| `qg-check-runner` | Command and optional test check execution | core |
| `qg-check-node-test` | Node test discovery and concise reporter | core |
| `qg-check-unittest` | Python test discovery | core |
| `qg-check-jest` | Project-local Jest invocation | core |
| `qg-check-vitest` | Project-local Vitest invocation | core |
| `qg-check-cargo` | Cargo test invocation | core |
| `qg-rule-testing` | Fixtures and assertions for rule authors | core |
| `qg-stdin-adapter` | Snapshot stdin rule factory and command caching | core |
| `qg-rules-git` | Git hygiene policies | core |
| `qg-rules-files` | File layout, content/directory limits, Markdown policies and reference extractors | core, Markdown parser |
| `qg-rules-akb` | Opt-in AKB managed Markdown and review inventory checks | core, Markdown parser |
| `qg-rules-js` | JS/TS directives, fixture practices, package manifests and pnpm integrity | core, TypeScript parser |
| `qg-rules-biome` | Biome stdin format adapter | core, stdin-adapter |
| `qg-rules-prettier` | Prettier stdin check adapter | core, stdin-adapter |
| `qg-rules-eslint` | ESLint stdin JSON adapter | core, stdin-adapter |
| `qg-rules-cspell` | Spelling and project dictionaries | core, CSpell library |
| `qg-rules-recommended` | Default Git/file policy composition | core, git/files rules |
| `qg` | CLI configuration, hooks, daemon, rendering and exit status | core, check-runner, recommended, YAML parser |

Public names use `@slop-lab/`. The private root is `@this-project/qg-repo` and
is never published. Local-only workspaces use `@this-project/...`.

## Selecting policies

```yaml
presets: [js]
ruleModules:
  - "@slop-lab/qg-rules-biome"
  - "@slop-lab/qg-rules-cspell"
rules:
  external/biome: error
  external/cspell: error
```

The default CLI graph contains Git/file policies, including Markdown, without
the JS/TS package, TypeScript parser or CSpell. The optional `qg-rules-js`
package groups source directives, test fixtures, package manifests and pnpm
integrity. The `js` preset loads its collection; focused `js-directives` and
`js-test-fixtures` presets select subsets from that same installed package.
Per-rule settings control enablement, severity and options.

`qg-rules-files` groups layout, limits, Markdown policies and source references. It exposes
individual rules and `layoutRules`, `fileLimitRules`, `markdownRules`, `sourceRules` collections
for library callers. The recommended set enables the language-independent Git,
file, and Markdown policies. Core's generic custom-path helper has no parser
dependency. Its versioned reference extractor factory is also public for custom
rule modules; see [source file references](source-references.md).

Each external tool adapter owns its protocol and diagnostics. Shared snapshot
stdin execution lives in `qg-stdin-adapter`, without a tool registry. Tool binaries
are supplied by the consuming project. These integrations remain separate from
the JS source/manifest/fixture policy collection.

`qg-check-runner` exposes `runChecks` without a CLI dependency. Test adapters
are installed separately and resolved from the project. See the [checks API](checks-api.md). `qg-rule-testing`
provides fixtures/assertions for rule authors, independently of check execution.

Repository-only policies use the same public provider and helper interfaces
through `scripts/qg-rules.mjs`; they are not built into core or the CLI.

Rule collections use `qg-rules-*`. Support libraries name their role explicitly:
`qg-stdin-adapter` builds command-backed rules, `qg-rule-testing` supplies rule
fixtures/assertions, and `qg-check-runner` executes shared command/test checks.
These names do not change the top-level `checks` configuration or rule IDs.

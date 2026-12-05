# Package boundaries

The public packages in each release share one version and use exact internal pins. Package
boundaries follow coherent development domains, integrations and public library
roles. Individual rules and selections share their domain package.

| Package | Responsibility | Runtime dependencies |
| --- | --- | --- |
| `qg-core` | Rule runner, snapshots, providers and configuration types | Node.js only |
| `qg-run-checks` | Command and optional test check execution | core |
| `qg-test-adapter-node-test` | Node test discovery and concise reporter | core |
| `qg-test-adapter-unittest` | Python test discovery | core |
| `qg-test-adapter-jest` | Project-local Jest invocation | core |
| `qg-test-adapter-vitest` | Project-local Vitest invocation | core |
| `qg-test-adapter-cargo` | Cargo test invocation | core |
| `qg-rule-test-utils` | Fixtures and assertions for rule authors | core |
| `qg-rule-adapter-stdin` | Snapshot stdin rule factory and command caching | core |
| `qg-rules-git` | Git hygiene policies | core |
| `qg-rules-files` | File layout, content/directory limits, Markdown policies and reference extractors | core, Markdown parser |
| `qg-rules-js` | JS/TS directives, fixture practices, package manifests and pnpm integrity | core, TypeScript parser |
| `qg-rules-biome` | Per-file Biome formatting rule | core, rule-adapter-stdin |
| `qg-rules-prettier` | Per-file Prettier formatting rule | core, rule-adapter-stdin |
| `qg-rules-eslint` | Per-file ESLint lint rule | core, rule-adapter-stdin |
| `qg-rules-cspell` | Spelling and project dictionaries | core, CSpell library |
| `qg-rules-recommended` | Default Git/file policy composition | core, git/files rules |
| `qg` | CLI configuration, hooks, daemon, rendering and exit status | core, run-checks, recommended, YAML parser |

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

External rule packs are owned and installed by their consumers. They are not
part of the QG release graph; see the [plugin contract](plugin-contract.md).

`qg-rules-files` groups layout, limits, Markdown policies and source references. It exposes
individual rules and `layoutRules`, `fileLimitRules`, `markdownRules`, `sourceRules` collections
for library callers. The recommended set enables the language-independent Git,
file, and Markdown policies. Core's generic custom-path helper has no parser
dependency. Its versioned reference extractor factory is also public for custom
rule modules; see [source file references](source-references.md).

Biome, Prettier, and ESLint stay in `qg-rules-*`: they inspect individual files
through the rule engine even though they invoke external tools. Each rule
package owns its tool protocol and diagnostics. Shared snapshot stdin execution
lives in `qg-rule-adapter-stdin`, without a tool registry. Tool binaries are
supplied by the consuming project.

`qg-run-checks` exposes `runChecks` without a CLI dependency. Test adapters
are installed separately and resolved from the project. See the [checks API](checks-api.md).
`qg-rule-test-utils` supplies fixtures and assertions for testing rule
implementations; it does not execute configured project test checks.

Repository-only policies use the same public provider and helper interfaces
through `scripts/qg-rules.mjs`; they are not built into core or the CLI.

## Adapter naming

Use `qg-<kind>-adapter-<method>` for adapter packages. The kind names the QG
extension surface, and the method names the transport or test framework:

- `qg-rule-adapter-stdin` builds rules backed by a command's stdin.
- `qg-test-adapter-<type>` integrates a project test framework. The suffix
  matches the configured check `type`, for example `qg-test-adapter-node-test`.

Use `qg-contract-<kind>` only if the shared contract needs its own package.
The existing check configuration and rule types remain in `qg-core`; an
adapter does not need a separate contract package just to follow the naming rule.
Runners, rule test utilities, and rule collections are not adapter packages.

## Migrating package names

Upgrade the CLI or check runner and the installed test adapters together. The
new runner resolves only the new adapter names. Replace old dependencies and
import specifiers with the names below (all under `@slop-lab/`). For direct Node
reporter invocations, replace the package name and keep `/node-test-reporter`.
The `checks` configuration, check types, rule IDs, and exported API names are
unchanged.

| Previous name | New name |
| --- | --- |
| `qg-check-runner` | `qg-run-checks` |
| `qg-check-<type>` | `qg-test-adapter-<type>` |
| `qg-rule-testing` | `qg-rule-test-utils` |
| `qg-stdin-adapter` | `qg-rule-adapter-stdin` |

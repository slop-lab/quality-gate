# Repository checks

This repository consumes its published interfaces through root `.qg.yaml`.
`qg` and `qg check` run rules followed by shared command/test checks.
The pre-commit hook selects index contents for rules and runs the same shared
checks. `just ci` checks the complete working tree. Build and external command
checks use the working tree; staged rules use the index snapshot.

| Component | Repository use |
| --- | --- |
| Recommended rules | Git hygiene, file/directory limits, Markdown characters and tables, suppression reasons, root requirements and local documentation links. |
| `presets: [js]` | JS/TS directives, syntax-aware fixture checks, package names and pnpm integrity from one optional package. |
| CSpell rule module | Spelling in documentation, source and repository scripts using project dictionaries. |
| Filename/path rules | Kebab-case source names and TypeScript source under package `src` directories, matching the build layout. |
| Companion requirements | Every workspace package includes its README, license and TypeScript project. |
| Directory inventory | Root `DIRECTORY.md` covers Git-visible source not owned by a nearer inventory. |
| Local rule provider | Package names follow directory names; license and Node.js engines match the root; internal dependencies use exact publishable versions and resolve to workspace manifests. |
| Shared checks API | `@slop-lab/qg-check-runner` runs checks and loads the selected adapter. |
| Shared command checks | Complete Biome validation, Markdown style, and package builds/type checks. |
| Node test adapter | Compiled package tests and repository script tests, with concise failure output. |
| Adapter examples | Real CLI and pre-commit checks exercise each example in an isolated Git repository. |

## Project-specific policy through a public interface

`scripts/qg-rules.mjs` exports `ruleProvider` using `createRuleProvider` from
`@slop-lab/qg-core`, including its dependency-free `createFilePathRule` helper.
The CLI loads it through `ruleModules`; it has no repository-specific execution
path. The policy reads manifests through the injected filesystem, including
index snapshots during pre-commit. A shared root `package.json` change triggers
revalidation of all package manifests through `recheckOnChanges`.

The provider is tested next to its implementation in `scripts/qg-rules.test.mjs`
using the public `@slop-lab/qg-rule-testing` fixture and rule helpers. Both
`just test` and QG's Node test check include these source tests.
`tsconfig.scripts.json` also checks the repository scripts and build configuration
as part of the regular TypeScript build.

## Spelling policy

`cspell.json` contains reviewed project terminology. Narrow file overrides cover
Unicode script identifiers and intentional invalid fixture words. Test files
remain checked; neither tests nor source strings are broadly excluded. New
ordinary misspellings should be fixed rather than added to the dictionary.
CSpell's own configuration and dictionaries are loaded from the working tree.

## Tool selection

Biome is the repository's formatter and linter, loaded through the independent
`@slop-lab/qg-rules-biome` module. The stdin rule checks staged formatting;
the shared `biome check` validates the working tree. Biome checks unused
code, misused or floating promises, empty blocks, and import cycles.
TypeScript checks missing returns and unintended switch fallthrough.
External daemon execution remains optional; normal local rules use the same
provider interface without requiring an extra service.

`pnpm run lint-content` checks Markdown in the working tree, excluding
dependencies, build output, and local QG state. It runs in the pre-commit
hook and `just ci`. `.markdownlint-cli2.yaml` allows long lines and keeps
the other default style rules. CSpell checks spelling separately.

The repository uses the checked-in QG source and locked workspace dependencies.
The existing `files/max-lines` warning baseline contains two files:
`docs/cli.md` and `packages/cli/src/hooks.test.ts`. The warnings remain visible
in full scans; neither file has an exemption.

## Development commands

```sh
just qg
just qg check --full
just qg check --full --rules-only
just qg run-hook pre-commit
just test
just test-examples
just ci
just release-check
just audit
```

`just qg` builds the CLI before running it. `just ci` builds once before running
the full rule scan, Biome, Markdown lint, and package and script tests in
parallel. The npm dry-run preview follows those checks because its prepack
scripts write build output. `just release-check` runs the same gate. Package
previews include all public packages, and never publish them.

`just audit` runs `pnpm audit` separately and exposes its output and exit
status. Use it for manual or scheduled audits; it is not part of the merge gate.

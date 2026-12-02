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

## Consumer rule regression

<!-- cspell:words esac lrad mktemp -->

The offline fixture test runs in `just test` and `just ci`. It builds no
consumer project and needs no consumer clone, registry, or prior QG build.
After `just build`, run it by itself with:

```sh
node --test scripts/consumer-regression.test.mjs
```

The fixtures model tracked generated reports (AKB), path exclusions
(Knowledge Atlas), generated Cargo lockfiles (DCM), Markdown link coordinates
(Wikai), and directory-scoped companion exclusions (LRAD CC). Each also has
authored input that must still be diagnosed. Review the exact expected
diagnostics before changing the fixture snapshots.

To compare all five fixtures after building only the current CLI, run:

```sh
node scripts/consumer-regression.mjs
```

This uses the saved previous diagnostics from `019f454ab47da25aa3bbb1eb931c67868afabd98`
and reports the historical `added` and `removed` diagnostics. The `unexpected`
delta compares the current scan to reviewed expectations. Exit `0` allows
reviewed historical changes; `1` means an unexpected change and `2` means the
scan or setup failed. Only the current scan is timed in saved-baseline mode.

### Compare two builds

Build the baseline in a temporary directory so its dependencies and build
outputs do not replace the candidate's. The baseline below is the QG source
used for Wikai's reviewed archives and supports its active rule configuration.
Dependency installation can require the network; the fixture comparison needs
only the two built CLIs and Git.

```sh
baseline=$(mktemp -d)
git archive 019f454ab47da25aa3bbb1eb931c67868afabd98 | tar -x -C "$baseline"
(cd "$baseline" && pnpm install --frozen-lockfile && just build)
just build
node scripts/consumer-regression.mjs --baseline "$baseline/packages/cli/dist/index.mjs"
```

The JSON report compares `check --full --rules-only --format json` for each
case. It ignores output order but preserves duplicate diagnostics, path,
start and end coordinates, rule, severity, and message. It reports elapsed
wall time per invocation and a median of three samples by default, alternating
which CLI runs first. Timings are observations, not pass thresholds. Use
`--runs 1` for a single comparison. Exit `0` means identical diagnostics,
`1` means a diagnostic changed, and `2` means a scan or setup failed. QG's own
exit `1` with valid diagnostics is a successful scan, not a setup failure.

Against this baseline, the fixture comparison reports two expected removals:
the line-limit finding on generated `Cargo.lock` and the missing companion
inside the scoped `.run` directory. Both were false positives fixed on `main`;
the authored file and directories outside the exclusion still produce findings.
The lockfile removal also occurs in the real DCM `main` checkout at
`faccaa270d408b1ced92f60eb417e1f030f96174`; its `development` branch already
declares `Cargo.lock` as generated.

### Compare actual DIM consumers

Use the `dimAddress` values returned by `dim-workspace repositories`. The
`dim://` helper uses DIM's read-only `dim-read` transport. Clone into temporary
directories, not into this working tree. The configured consumer branches used
for the comparison are:

| Directory | Branch | Revision |
| --- | --- | --- |
| `akb` | `development` | `25544eae2be4671cfb12289b78445dc438ff2d43` |
| `knowledge-atlas` | `main` | `3f6aa4d655a6a989d853f19cc4b3cce457422c9e` |
| `dcm` | `development` | `1c2bf058f0b887b749a87d4295c8dbb4d49fe434` |
| `wikai` | `main` | `dd6b2fd60c3abdfd981e502e987a321a027a61f1` |
| `lrad-cc` | `development` | `68baaa3a7605c0e576fa690b707a3465736d9ade` |

For example, after confirming the addresses in the catalog:

```sh
repos=$(mktemp -d)
for name in akb knowledge-atlas dcm wikai lrad-cc; do
  case "$name" in knowledge-atlas|wikai) branch=main ;; *) branch=development ;; esac
  git -c protocol.version=0 clone --branch "$branch" "dim://$name/main" "$repos/$name" || break
done
```

For exact replay, detach the temporary clones at the listed revisions. Keep
the same installed providers and tools for both scans. For the comparison
above, link this checkout's built `packages/rules-js` as
`node_modules/@slop-lab/qg-rules-js` in AKB and LRAD CC, in `.dim/qg` for
Knowledge Atlas, and in `web` for DCM. Use `npm ci --ignore-scripts --no-audit
--no-fund` in Wikai to install its locked rule providers and formatter tools.
For pnpm, use the consumer's `packageManager` version, including when the
lockfile rule invokes it in a temporary workspace. A tool validation error can
appear as a diagnostic even when the CLI itself produces valid JSON.

```sh
node scripts/consumer-regression.mjs --baseline "$baseline/packages/cli/dist/index.mjs" --repos "$repos"
```

The report includes the five checkout revisions. Run only on disposable,
clean, trusted clones without a QG daemon: QG can load local providers and
their tools and may set up a local Git hook. This comparison does not run
consumer command or test checks, or change their tracked files.

On the revisions above, the scan at QG `69b8fff` and the historical baseline
had identical diagnostics, including locations and messages. Each median is
from three full rule scans per build on the same checkout; these measurements
are not performance thresholds.

| Consumer | Diagnostics in each build | Previous median (ms) | Current median (ms) |
| --- | ---: | ---: | ---: |
| `akb` | 9 | 6598 | 7978 |
| `knowledge-atlas` | 0 | 9109 | 8556 |
| `dcm` | 60 | 2834 | 2886 |
| `wikai` | 0 | 62494 | 65392 |
| `lrad-cc` | 0 | 1054 | 1091 |

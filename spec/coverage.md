<!-- akb-spec:format:v1 -->

# Specification coverage

All blocks await review. This ledger separates production modules, test and example sources, and repository inputs. See the counts and second-pass findings below and [review inventory](review-inventory.md) for evidence and decisions.

## Production modules

Paths in this table are relative to `packages/`. `Trivial` means a forwarding barrel, not an exclusion of its public API.

| Path | Block IDs or disposition |
| --- | --- |
| `test-adapter-cargo/src/index.ts` | `checks-cargo`, `checks-cargo-target-discovery` |
| `test-adapter-jest/src/index.ts` | `checks-jest`, `node-package-binary` |
| `test-adapter-node-test/src/index.ts` | `checks-node-test`, `checks-node-cache`, `workspace-build-exports` |
| `test-adapter-node-test/src/node-test-reporter.ts` | `checks-node-reporter` |
| `test-adapter-node-test/src/node-test.ts` | `checks-node-file-selection`, `checks-node-cache-fingerprint`, `check-cache-input-validation` |
| `run-checks/src/checks.ts` | `checks-configured-execution`, `checks-adapter-resolution`, `checks-default-invocation`, `checks-failure-metadata`, `checks-node-cache-publication`, `checks-artifact-scope`; Q21 |
| `run-checks/src/index.ts` | Trivial: re-exports the check runner API |
| `test-adapter-unittest/src/index.ts` | `checks-unittest`, `unittest-defaults` |
| `test-adapter-vitest/src/index.ts` | `checks-vitest`, `node-package-binary` |
| `cli/src/check-config.ts` | `config-check-shapes`, `checks-command-arguments`, `checks-type-fields`, `check-cache-input-validation`; Q21 |
| `cli/src/config-values.ts` | `config-root-and-nested`, `config-check-shapes`, `checks-type-fields` |
| `cli/src/config.ts` | `config-root-and-nested`, `config-root-priority`, `config-nested-order`, `config-path-overrides`, `config-presets`, `config-custom-modules`, `data-generated-artifacts`; Q9 |
| `cli/src/daemon.ts` | `cli-daemon`, `daemon-wire-protocol`, `daemon-status-exit`, `daemon-watch-generation`; Q4, Q10 |
| `cli/src/hooks.ts` | `hook-install`, `hook-script-invocation`, `hook-stale-detection` |
| `cli/src/index.ts` | `cli-check-result`, `cli-argument-errors`, `cli-stylish-output`, `cli-json-output`, `scan-staged`, `scan-full`, `scan-mode-precedence`, `cli-rule-catalog`, `cli-rule-catalog-text`, `hook-startup-policy`, `hook-pre-commit`, `cli-daemon`, `cache-command-scope` |
| `cli/src/rule-sets.ts` | `config-presets`, `config-custom-modules`, `config-module-export-order`, `config-unloaded-rule-settings` |
| `core/src/artifacts.ts` | `data-generated-artifacts`, `artifact-definition-conflicts`, `artifact-exclusion-precedence`, `data-default-artifact-patterns` |
| `core/src/cache.ts` | `data-rule-cache`, `cache-command-scope`, `cache-write-serialization`, `cache-key-digest`; Q7, Q11, Q18 |
| `core/src/changes.ts` | `execution-recheck`, `recheck-trigger-order` |
| `core/src/config.ts` | `config-path-overrides`, `config-override-merge`, `config-directory-scope`, `config-glob-syntax`, `generated-contribution-order` |
| `core/src/discovery.ts` | `execution-discovery`, `runner-presence-gate`, `presence-condition-logic`, `presence-condition-validation`, `presence-nearest-order` |
| `core/src/file-rule.ts` | `api-path-rules`, `path-callback-diagnostic` |
| `core/src/fs.ts` | `worktree-file-operations`, `runner-provider-defaults`; Q8 |
| `core/src/git.ts` | `scan-staged`, `scan-git-diff`, `git-change-status`, `index-file-operations`; Q8 |
| `core/src/index.ts` | Trivial: re-exports the core API |
| `core/src/node-package.ts` | `node-package-binary` |
| `core/src/plugins.ts` | `data-plugin-fingerprints`, `recheck-trigger-order`; Q18 |
| `core/src/process.ts` | `api-process`, `process-io-boundaries` |
| `core/src/rule-provider.ts` | `api-rule-provider`, `provider-discovery-metadata`, `provider-diagnostic-validation`, `provider-request-dispatch` |
| `core/src/runner.ts` | `api-quality-gate-runner`, `runner-provider-defaults`, `runner-execution-order`, `runner-presence-gate`, `api-diagnostics`, `diagnostic-advice-only`, `execution-suppression`, `scan-mode-precedence`, `generated-contribution-order` |
| `core/src/suppression.ts` | `execution-suppression`, `suppression-range-pairing`, `suppression-diagnostic-offset`, `docs-suppression-reasons` |
| `core/src/types.ts` | `api-quality-gate-runner`, `api-rule-provider`, `api-process`, `api-diagnostics`, `diagnostic-advice-only`, `checks-type-fields`, `git-change-status` |
| `rule-test-utils/src/fixtures.ts` | `api-rule-fixtures`, `fixture-run-input-selection`, `fixture-option-layering`, `fixture-cleanup`, `api-diagnostic-assertions` |
| `rule-test-utils/src/index.ts` | Trivial: re-exports the fixture API |
| `rules-biome/src/index.ts` | `tools-biome`, `tools-read-only`, `biome-result-protocol`, `stdin-argument-policy` |
| `rules-cspell/src/index.ts` | `tools-cspell`, `cspell-binary-selection`, `cspell-cache-refresh`, `cspell-issue-output` |
| `rules-eslint/src/index.ts` | `tools-eslint`, `tools-read-only`, `eslint-exit-threshold`, `stdin-argument-policy` |
| `rules-files/src/directory-limits.ts` | `files-directory-count`, `directory-count-filtering`, `directory-count-threshold-validation` |
| `rules-files/src/directory-md-policy.ts` | `docs-directory-inventory`, `directory-entry-matching`, `directory-untracked-reasons`, `directory-inventory-entry-exemptions` |
| `rules-files/src/directory-md.ts` | `directory-document-sections`, `directory-document-render`, `directory-entry-matching`, `directory-untracked-reasons` |
| `rules-files/src/document-files.ts` | `document-policy-selection`, `docs-allowed-characters`, `docs-table-padding`, `docs-table-row-numbers`, `docs-suppression-reasons` |
| `rules-files/src/document-references.ts` | `docs-local-references`, `docs-reference-targets`, `docs-strict-reference-mode`, `document-reference-style-selection`; Q13 |
| `rules-files/src/file-paths.ts` | `files-allowed-names`, `files-allowed-paths` |
| `rules-files/src/file-references.ts` | `docs-source-references`, `docs-reference-targets`, `reference-plugin-execution`, `reference-cache-validation` |
| `rules-files/src/index.ts` | `api-file-rule-bundles` |
| `rules-files/src/limits.ts` | `files-byte-limit`, `files-line-length`, `files-line-count`, `files-limit-eligibility`, `files-text-measurement` |
| `rules-files/src/markdown-characters.ts` | `docs-allowed-characters` |
| `rules-files/src/markdown-links.ts` | `docs-local-references`, `docs-source-references`, `markdown-definition-resolution` |
| `rules-files/src/markdown-table-style.ts` | `docs-table-padding`, `docs-table-row-numbers`, `markdown-pipe-boundaries`, `markdown-padding-width`, `markdown-number-column-selection`; Q16 |
| `rules-files/src/required-files.ts` | `repo-readme`, `repo-gitattributes`, `repo-companion-files`, `repo-companion-selection`, `repo-attribute-baseline-values` |
| `rules-files/src/source-comment-references.ts` | `docs-source-references`, `source-comment-location` |
| `rules-files/src/source-references.ts` | `docs-source-references`, `reference-plugin-execution`, `reference-cache-validation` |
| `rules-files/src/suppression-reason.ts` | `docs-suppression-reasons` |
| `rules-git/src/gitkeep.ts` | `git-lone-placeholder`, `git-placeholder-eligibility`; Q19 |
| `rules-git/src/ignored-tracked.ts` | `git-ignored-tracked`, `git-tracked-scan-scope` |
| `rules-git/src/index.ts` | Trivial: re-exports Git rules |
| `rules-git/src/nested-gitignore.ts` | `git-ignore-placement`, `git-ignore-fixed-prefix` |
| `rules-git/src/tracked-local.ts` | `git-local-files`, `git-tracked-scan-scope`; Q15 |
| `rules-js/src/check-js-projects.ts` | `js-type-check-directive` |
| `rules-js/src/fixture-copy.ts` | `js-test-fixture-copy`, `js-fixture-default-suffixes`; Q17 |
| `rules-js/src/index.ts` | `api-js-rule-bundles`, `config-presets` |
| `rules-js/src/package-name.ts` | `js-package-names`, `js-package-allowlist-boundaries` |
| `rules-js/src/pnpm.ts` | `js-competing-lockfile`, `js-pnpm-lockfile`, `pnpm-shadow-cleanup`; Q14 |
| `rules-js/src/require-ts-check.ts` | `js-type-check-directive` |
| `rules-prettier/src/index.ts` | `tools-prettier`, `tools-read-only`, `prettier-result-protocol`, `stdin-argument-policy` |
| `rules-recommended/src/index.ts` | `config-presets` |
| `rule-adapter-stdin/src/index.ts` | `api-stdin-rule`, `tools-read-only`, `stdin-invocation-resolution`, `stdin-file-selection`, `stdin-result-cache`, `stdin-argument-policy` |

## Repository execution and public surfaces

QG is a CLI and library. There is no web API or screen in the tracked tree. External subprocesses, the project daemon, hooks, caches, publishing, and runner jobs are separate surfaces, not screens.

| Entry or tracked input | Block IDs or disposition |
| --- | --- |
| `qg`, `qg check`, `qg help`, `-h`, `--help`, `--full`, `--changed`, `--staged`, `--working-tree`, `--base`, `--head`, `--rules-only`, `--format`, `--root`, `--config` | `cli-check-result`, `cli-argument-errors`, `cli-stylish-output`, `cli-json-output`, `scan-full`, `scan-staged`, `scan-git-diff`, `scan-mode-precedence`, `checks-configured-execution`, `config-root-priority` |
| `qg rules`, `qg hooks install --force`, `qg run-hook pre-commit` | `cli-rule-catalog`, `hook-install`, `hook-script-invocation`, `hook-pre-commit` |
| `qg daemon start/status/stop`, `qg cache clear --rule` | `cli-daemon`, `daemon-status-exit`, `daemon-wire-protocol`, `cache-command-scope` |
| Package exports and manifest data, `packages/*/package.json` | `workspace-build-exports`, `repo-public-package`; exported contracts below |
| YAML configuration, `.qg.yaml`, `packages/.qg.yaml`, `examples/*/qg.config.yaml` | `config-root-and-nested`, `config-path-overrides`, `checks-configured-execution`, `config-presets`, `config-custom-modules`, `data-generated-artifacts` |
| `tsdown.config.ts` | `workspace-build-exports` |
| `scripts/run-task.mjs` | `workspace-build-order`, `workspace-task-dispatch`, `repo-build-cleanup` |
| `scripts/workspace-packages.mjs` | `workspace-package-discovery`, `repo-build-cleanup` |
| `scripts/qg-rules.mjs` | `repo-public-package`, `workspace-package-dependencies`; Q20 |
| `scripts/publish-release.mjs` | `workspace-publish-stop`; Q5 |
| `justfile`, `package.json`, `mise.toml`, `pnpm-workspace.yaml` | `workspace-bootstrap`, `workspace-build-order`, `workspace-test-recipes`, `workspace-task-dispatch`, `workspace-release-preview`, `workspace-ci-toolchain`, `repo-public-package`; Q5, Q6 |
| `.dim/ci/runner.yml`, `.dim/ci/source.sh` | `workspace-ci-snapshot`, `workspace-ci-toolchain`; Q6 |
| `biome.json`, `cspell.json` | Repository tool policies; `tools-biome`, `tools-cspell` |
| `tsconfig.base.json`, `tsconfig.json`, `tsconfig.scripts.json`, `packages/*/tsconfig.json` | Build and type-check inputs; `repo-build-cleanup` |
| `.gitattributes`, `.gitignore`, `.editorconfig`, `examples/*/.gitattributes`, `examples/*/.gitignore` | `repo-gitattributes`, `git-ignored-tracked`; editor settings are trivial whitespace conventions |
| `pnpm-lock.yaml`, `examples/cargo/Cargo.lock` | Generated dependency data, not authored modules; `js-pnpm-lockfile`, `checks-cargo` exercise the corresponding formats |

## Public library exports and data

All published packages expose their root entry and `./package.json`. Package groups below use short directory names. Public types are grouped with the operation that consumes or emits them.

| Entry or format | Block IDs |
| --- | --- |
| Core runner, run options, rule context and diagnostics (including suggestions and metadata) | `api-quality-gate-runner`, `runner-execution-order`, `runner-provider-defaults`, `api-diagnostics`, `execution-suppression` |
| Core filesystem, Git changes and process providers, plus change, input and result types | `worktree-file-operations`, `index-file-operations`, `git-change-status`, `api-process`, `process-io-boundaries` |
| Core discovery, path helper, triggers, glob and path configuration | `execution-discovery`, `runner-presence-gate`, `execution-recheck`, `api-path-rules`, `path-callback-diagnostic`, `config-glob-syntax`, `config-override-merge`, `config-directory-scope` |
| Core provider construction and execution, plugin fingerprints, and package binary lookup | `api-rule-provider`, `provider-discovery-metadata`, `provider-diagnostic-validation`, `data-plugin-fingerprints`, `node-package-binary` |
| Core generated registry, suppression comments, cache store, keys and JSON values | `data-default-artifact-patterns`, `artifact-definition-conflicts`, `artifact-exclusion-precedence`, `execution-suppression`, `suppression-range-pairing`, `data-rule-cache`, `cache-key-digest`, `cache-write-serialization` |
| `rules-files` arrays, directory document parser and renderer, file reference API | `api-file-rule-bundles`, `directory-document-sections`, `directory-document-render`, `directory-entry-matching`, `reference-plugin-execution`, `reference-cache-validation` |
| `rules-js`, `rules-git`, `rules-recommended` | `api-js-rule-bundles`, `config-presets`, individual JS and Git policy blocks |
| `rules-biome`, `rules-prettier`, `rules-eslint`, `rules-cspell`, `rule-adapter-stdin` | `tools-biome`, `tools-prettier`, `tools-eslint`, `tools-cspell`, `api-stdin-rule`, `stdin-invocation-resolution`, `stdin-file-selection`, `stdin-result-cache` |
| `run-checks` and typed check adapters, including Node `./node-test-reporter` | `checks-configured-execution`, `checks-artifact-scope`, `checks-node-file-selection`, `checks-node-reporter`, `checks-node-cache-fingerprint`, `unittest-defaults`, `checks-jest`, `checks-vitest`, `checks-cargo` |
| `rule-test-utils` fixture creation and cleanup, `runRule`, `assertDiagnostic` | `api-rule-fixtures`, `fixture-cleanup`, `fixture-run-input-selection`, `fixture-option-layering`, `api-diagnostic-assertions` |

## Test and example sources

Test and example sources are listed separately from production modules. They exercise the listed contracts and do not add independent product requirements.

| Directory relative to root | File names and role |
| --- | --- |
| `packages/test-adapter-node-test/src` | `node-test.test.ts` (`checks-node-test`) |
| `packages/run-checks/src` | `checks.test.ts` (checks and Cargo output discovery) |
| `packages/cli/src` | `config.test.ts`, `cspell.test.ts`, `custom-rules.test.ts`, `daemon.test.ts`, `hooks.test.ts`, `rule-sets.test.ts` (CLI, config, hooks, daemon, and presets) |
| `packages/core/src` | `artifacts.test.ts`, `cache.test.ts`, `changes.test.ts`, `config.test.ts`, `discovery.test.ts`, `git.test.ts`, `plugins.test.ts`, `process.test.ts`, `rule-provider.test.ts`, `runner.test.ts`, `suppression.test.ts` (core execution and storage) |
| `packages/rule-test-utils/src` | `fixtures.test.ts` (fixture and diagnostic helpers) |
| `packages/rules-biome/src` | `index.test.ts` (`tools-biome`) |
| `packages/rules-cspell/src` | `cspell.test.ts` (`tools-cspell`) |
| `packages/rules-eslint/src` | `index.test.ts` (`tools-eslint`) |
| `packages/rules-files/src` | `directory-limits.test.ts`, `directory-md.test.ts`, `document-references.test.ts`, `file-paths.test.ts`, `limits.test.ts`, `markdown-characters.test.ts`, `markdown-table-style.test.ts`, `required-files.test.ts`, `source-references.test.ts` (file and document policies) |
| `packages/rules-git/src` | `gitkeep.test.ts`, `ignored-tracked.test.ts`, `nested-gitignore.test.ts`, `tracked-local.test.ts` (Git policies) |
| `packages/rules-js/src` | `fixture-copy.test.ts`, `package-name.test.ts`, `pnpm.test.ts`, `require-ts-check.test.ts` (JS policies) |
| `packages/rules-js/test/fixtures/pnpm-with-npm-lock` | `package-lock.json`, `package.json`, `packages/app/package.json`, `pnpm-workspace.yaml` (synthetic workspace inputs for `js-competing-lockfile`) |
| `packages/rules-prettier/src` | `index.test.ts` (`tools-prettier`, `tools-read-only`) |
| `packages/rules-recommended/src` | `artifacts.test.ts`, `index.test.ts` (recommended selection and artifacts) |
| `packages/rule-adapter-stdin/src` | `index.test.ts` (`api-stdin-rule`) |
| `scripts` | `examples.test.mjs`, `qg-rules.test.mjs`, `workspace-packages.test.mjs` (example integrations, package metadata, build cleanup) |
| `examples/cargo` | `src/lib.rs`, `Cargo.toml`, `package.json` (sample arithmetic and Cargo release-independent test invocation) |
| `examples/directory-md` | `show.mjs`, `DIRECTORY.md` (sample file and inventory data) |
| `examples/jest` | `sum.test.cjs`, `package.json` (demonstration of `checks-jest`) |
| `examples/markdown-formatters` | `table.md`, `biome-format.json`, `package.json` (formatter inputs) |
| `examples/node-test` | `test/sum.test.mjs`, `package.json` (demonstration of `checks-node-test`) |
| `examples/unittest` | `tests/test_sum.py`, `package.json` (demonstration of `checks-unittest`) |
| `examples/vitest` | `sum.test.mjs`, `package.json` (demonstration of `checks-vitest`) |

README files, `docs/`, `spec/`, and licenses are explanatory documents, review drafts, or legal notices, not implementation. The example table and directory inventory are tracked inputs as listed above. Built distributions, dependencies, caches, and native build outputs are not in `git ls-files`; they are not source. No tracked vendored implementation was identified.

## Reconciliation and review passes

Production: 73 modules (67 package sources, four repository scripts, one bundle config, one runner shell script). 69 have block links and 4 only forward exports. In addition, 47 test sources and 6 example sources are accounted for, for 126 source files total. Runner YAML, build recipes, and configuration inputs are inventoried separately from modules.

The final ledger classifies 293 tracked paths. To compare package modules to the tracked inventory:

```sh
diff -u \
  <(git ls-files 'packages/*/src/*.ts' | grep -v '\.test\.ts$' | LC_ALL=C sort) \
  <(awk -F'`' '$2 ~ /^[^/]+\/src\/.*\.ts$/ {print "packages/" $2}' spec/coverage.md | LC_ALL=C sort)
```

The second pass started from the Git file list, package export maps, CLI dispatch and scripts, then crossed back from each area to its blocks and tests. It identified the reporter and directory renderer as separate public APIs and distinguished file and JS bundle exports from CLI presets.

The ledger now links those contracts and separates CI inputs, task dispatch and packaging from release recovery. The second pass also exposed the basename ambiguity in Q15 and the cache, watcher, and snapshot boundaries in Q1, Q8, Q10, and Q11.

A further pass read the directory counting, document syntax, discovery, fixture, packaging, and adapter boundary branches with their tests. It linked 30 new assertions, including shared document selection, trigger ordering, diagnostic advice, fixed ignore prefixes, and dependency validation. It separated unsupported interpretations of numbering, fixture symbols, cache keys, placeholders, dependencies, and check identity into Q16 through Q21. No additional source files were found.

Open areas are deliberate questions, not implied guarantees: snapshot boundaries; host and daemon permissions, timeout and concurrency; diagnostic redaction; cache format, freshness, and lifetime; path and reference edge cases; and supported release, deployment, and partial recovery policies. See Q1 through Q21 in the review inventory. No approval status is recorded here.

<!-- akb-spec:format:v1 -->

# Specification coverage

All blocks await review. This ledger separates production modules, test and example sources, and repository inputs. See the counts and second-pass findings below and [review inventory](review-inventory.md) for evidence and decisions.

## Production modules

Paths in this table are relative to `packages/`. `Trivial` means a forwarding barrel, not an exclusion of its public API.

| Path | Block IDs or disposition |
| --- | --- |
| `check-cargo/src/index.ts` | `checks-cargo` |
| `check-jest/src/index.ts` | `checks-jest` |
| `check-node-test/src/index.ts` | `checks-node-test`, `checks-node-cache` |
| `check-node-test/src/node-test-reporter.ts` | `checks-node-test` |
| `check-node-test/src/node-test.ts` | `checks-node-test`, `checks-node-cache` |
| `check-runner/src/checks.ts` | `checks-configured-execution`, `checks-adapter-resolution`, `checks-node-cache`, `checks-cargo` |
| `check-runner/src/index.ts` | Trivial: re-exports the check runner API |
| `check-unittest/src/index.ts` | `checks-unittest` |
| `check-vitest/src/index.ts` | `checks-vitest` |
| `cli/src/check-config.ts` | `checks-configured-execution`, `checks-adapter-resolution` |
| `cli/src/config-values.ts` | `config-root-and-nested`, `config-path-overrides` |
| `cli/src/config.ts` | `config-root-and-nested`, `config-path-overrides`, `config-presets`, `config-custom-modules`, `data-generated-artifacts` |
| `cli/src/daemon.ts` | `cli-daemon` |
| `cli/src/hooks.ts` | `hook-install` |
| `cli/src/index.ts` | `cli-check-result`, `scan-staged`, `scan-full`, `scan-git-diff`, `cli-rule-catalog`, `hook-startup-policy`, `hook-pre-commit`, `cli-daemon`, `data-rule-cache` |
| `cli/src/rule-sets.ts` | `config-presets`, `config-custom-modules` |
| `core/src/artifacts.ts` | `data-generated-artifacts` |
| `core/src/cache.ts` | `data-rule-cache` |
| `core/src/changes.ts` | `execution-recheck` |
| `core/src/config.ts` | `config-path-overrides` |
| `core/src/discovery.ts` | `execution-discovery` |
| `core/src/file-rule.ts` | `api-path-rules` |
| `core/src/fs.ts` | `api-quality-gate-runner`, `scan-full`; Q8 |
| `core/src/git.ts` | `scan-staged`, `scan-git-diff`; Q8 |
| `core/src/index.ts` | Trivial: re-exports the core API |
| `core/src/node-package.ts` | `checks-adapter-resolution`, `config-custom-modules` |
| `core/src/plugins.ts` | `data-plugin-fingerprints` |
| `core/src/process.ts` | `api-process` |
| `core/src/rule-provider.ts` | `api-rule-provider` |
| `core/src/runner.ts` | `api-quality-gate-runner`, `api-diagnostics`, `execution-suppression`, `scan-staged` |
| `core/src/suppression.ts` | `execution-suppression`, `docs-suppression-reasons` |
| `core/src/types.ts` | `api-quality-gate-runner`, `api-rule-provider`, `api-process`, `api-diagnostics` |
| `rule-testing/src/fixtures.ts` | `api-rule-fixtures`, `api-diagnostic-assertions` |
| `rule-testing/src/index.ts` | Trivial: re-exports the fixture API |
| `rules-biome/src/index.ts` | `tools-biome`, `tools-read-only` |
| `rules-cspell/src/index.ts` | `tools-cspell` |
| `rules-eslint/src/index.ts` | `tools-eslint`, `tools-read-only` |
| `rules-files/src/directory-limits.ts` | `files-directory-count` |
| `rules-files/src/directory-md-policy.ts` | `docs-directory-inventory` |
| `rules-files/src/directory-md.ts` | `docs-directory-inventory` |
| `rules-files/src/document-files.ts` | `docs-local-references`, `docs-source-references` |
| `rules-files/src/document-references.ts` | `docs-local-references` |
| `rules-files/src/file-paths.ts` | `files-allowed-names`, `files-allowed-paths` |
| `rules-files/src/file-references.ts` | `docs-local-references`, `docs-source-references` |
| `rules-files/src/index.ts` | `api-file-rule-bundles` |
| `rules-files/src/limits.ts` | `files-byte-limit`, `files-line-length`, `files-line-count` |
| `rules-files/src/markdown-characters.ts` | `docs-allowed-characters` |
| `rules-files/src/markdown-links.ts` | `docs-local-references`, `docs-source-references` |
| `rules-files/src/markdown-table-style.ts` | `docs-table-padding`, `docs-table-row-numbers` |
| `rules-files/src/required-files.ts` | `repo-readme`, `repo-gitattributes`, `repo-companion-files` |
| `rules-files/src/source-comment-references.ts` | `docs-source-references` |
| `rules-files/src/source-references.ts` | `docs-source-references`, `data-plugin-fingerprints` |
| `rules-files/src/suppression-reason.ts` | `docs-suppression-reasons` |
| `rules-git/src/gitkeep.ts` | `git-lone-placeholder` |
| `rules-git/src/ignored-tracked.ts` | `git-ignored-tracked` |
| `rules-git/src/index.ts` | Trivial: re-exports Git rules |
| `rules-git/src/nested-gitignore.ts` | `git-ignore-placement` |
| `rules-git/src/tracked-local.ts` | `git-local-files` |
| `rules-js/src/fixture-copy.ts` | `js-test-fixture-copy` |
| `rules-js/src/index.ts` | `api-js-rule-bundles`, `config-presets` |
| `rules-js/src/package-name.ts` | `js-package-names` |
| `rules-js/src/pnpm.ts` | `js-competing-lockfile`, `js-pnpm-lockfile` |
| `rules-js/src/require-ts-check.ts` | `js-type-check-directive` |
| `rules-prettier/src/index.ts` | `tools-prettier`, `tools-read-only` |
| `rules-recommended/src/index.ts` | `config-presets` |
| `stdin-adapter/src/index.ts` | `api-stdin-rule`, `tools-read-only` |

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
| `scripts/qg-rules.mjs` | `repo-public-package` |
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
| `rules-biome`, `rules-prettier`, `rules-eslint`, `rules-cspell`, `stdin-adapter` | `tools-biome`, `tools-prettier`, `tools-eslint`, `tools-cspell`, `api-stdin-rule`, `stdin-invocation-resolution`, `stdin-file-selection`, `stdin-result-cache` |
| `check-runner` and typed check adapters, including Node `./node-test-reporter` | `checks-configured-execution`, `checks-artifact-scope`, `checks-node-file-selection`, `checks-node-reporter`, `checks-node-cache-fingerprint`, `unittest-defaults`, `checks-jest`, `checks-vitest`, `checks-cargo` |
| `rule-testing` fixture creation and cleanup, `runRule`, `assertDiagnostic` | `api-rule-fixtures`, `fixture-cleanup`, `fixture-run-input-selection`, `fixture-option-layering`, `api-diagnostic-assertions` |

## Test and example sources

Test and example sources are listed separately from production modules. They exercise the listed contracts and do not add independent product requirements.

| Directory relative to root | File names and role |
| --- | --- |
| `packages/check-node-test/src` | `node-test.test.ts` (`checks-node-test`) |
| `packages/check-runner/src` | `checks.test.ts` (checks and Cargo output discovery) |
| `packages/cli/src` | `config.test.ts`, `cspell.test.ts`, `custom-rules.test.ts`, `daemon.test.ts`, `hooks.test.ts`, `rule-sets.test.ts` (CLI, config, hooks, daemon, and presets) |
| `packages/core/src` | `artifacts.test.ts`, `cache.test.ts`, `changes.test.ts`, `config.test.ts`, `discovery.test.ts`, `git.test.ts`, `plugins.test.ts`, `process.test.ts`, `rule-provider.test.ts`, `runner.test.ts`, `suppression.test.ts` (core execution and storage) |
| `packages/rule-testing/src` | `fixtures.test.ts` (fixture and diagnostic helpers) |
| `packages/rules-biome/src` | `index.test.ts` (`tools-biome`) |
| `packages/rules-cspell/src` | `cspell.test.ts` (`tools-cspell`) |
| `packages/rules-eslint/src` | `index.test.ts` (`tools-eslint`) |
| `packages/rules-files/src` | `directory-limits.test.ts`, `directory-md.test.ts`, `document-references.test.ts`, `file-paths.test.ts`, `limits.test.ts`, `markdown-characters.test.ts`, `markdown-table-style.test.ts`, `required-files.test.ts`, `source-references.test.ts` (file and document policies) |
| `packages/rules-git/src` | `gitkeep.test.ts`, `ignored-tracked.test.ts`, `nested-gitignore.test.ts`, `tracked-local.test.ts` (Git policies) |
| `packages/rules-js/src` | `fixture-copy.test.ts`, `package-name.test.ts`, `pnpm.test.ts`, `require-ts-check.test.ts` (JS policies) |
| `packages/rules-js/test/fixtures/pnpm-with-npm-lock` | `package-lock.json`, `package.json`, `packages/app/package.json`, `pnpm-workspace.yaml` (synthetic workspace inputs for `js-competing-lockfile`) |
| `packages/rules-prettier/src` | `index.test.ts` (`tools-prettier`, `tools-read-only`) |
| `packages/rules-recommended/src` | `artifacts.test.ts`, `index.test.ts` (recommended selection and artifacts) |
| `packages/stdin-adapter/src` | `index.test.ts` (`api-stdin-rule`) |
| `scripts` | `examples.test.mjs`, `qg-rules.test.mjs`, `workspace-packages.test.mjs` (example integrations, package metadata, build cleanup) |
| `examples/cargo` | `src/lib.rs`, `Cargo.toml`, `package.json` (sample arithmetic and Cargo release-independent test invocation) |
| `examples/directory-md` | `show.mjs`, `DIRECTORY.md` (sample file and inventory data) |
| `examples/jest` | `sum.test.cjs`, `package.json` (demonstration of `checks-jest`) |
| `examples/markdown-formatters` | `table.md`, `biome-format.json`, `package.json` (formatter inputs) |
| `examples/node-test` | `test/sum.test.mjs`, `package.json` (demonstration of `checks-node-test`) |
| `examples/unittest` | `tests/test_sum.py`, `package.json` (demonstration of `checks-unittest`) |
| `examples/vitest` | `sum.test.mjs`, `package.json` (demonstration of `checks-vitest`) |

README files, `docs/`, `spec/`, and licenses are explanatory documents, review drafts, or legal notices, not implementation. The example table and directory inventory are tracked inputs as listed above. Built distributions, dependencies, caches, and native build outputs are not in `git ls-files`; they are not source. No tracked vendored implementation was identified.

## Reconciliation and second pass

Production: 72 modules (66 package sources, four repository scripts, one bundle config, one runner shell script). 68 have block links and 4 only forward exports. In addition, 47 test sources and 6 example sources are accounted for, for 125 source files total. Runner YAML, build recipes, and configuration inputs are inventoried separately from modules.

To compare package modules to the tracked inventory:

```sh
git ls-files 'packages/*/src/*.ts' | grep -v '\.test\.ts$' | LC_ALL=C sort > /tmp/qg-tracked-modules
awk -F'`' '$2 ~ /^[^/]+\/src\/.*\.ts$/ {print "packages/" $2}' spec/coverage.md |
  LC_ALL=C sort > /tmp/qg-covered-modules
diff -u /tmp/qg-tracked-modules /tmp/qg-covered-modules
```

The second pass started from the Git file list, package export maps, CLI dispatch and scripts, then crossed back from each area to its blocks and tests. It identified the reporter and directory renderer as separate public APIs and distinguished file and JS bundle exports from CLI presets.

The ledger now links those contracts and separates CI inputs, task dispatch and packaging from release recovery. The second pass also exposed the basename ambiguity in Q15 and the cache, watcher, and snapshot boundaries in Q1, Q8, Q10, and Q11.

Open areas are deliberate questions, not implied guarantees: snapshot boundaries; host and daemon permissions, timeout and concurrency; diagnostic redaction; cache format, freshness, and lifetime; path and reference edge cases; and supported release, deployment, and partial recovery policies. See Q1 through Q15 in the review inventory. No approval status is recorded here.

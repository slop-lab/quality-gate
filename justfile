set dotenv-load
set windows-shell := ["powershell.exe", "-NoLogo", "-NoProfile", "-Command"]

qg_cli := "packages/cli/dist/index.mjs"

default:
  @just --list

bootstrap:
  @node scripts/run-task.mjs install
  @just build
  @node {{qg_cli}} hooks install

build:
  @node scripts/run-task.mjs build

test: build
  @node --test --test-reporter=./packages/test-adapter-node-test/dist/node-test-reporter.mjs packages/*/dist/**/*.test.js scripts/*.test.mjs

test-examples: build
  @node --test --test-reporter=./packages/test-adapter-node-test/dist/node-test-reporter.mjs scripts/examples*.test.mjs

format:
  @node scripts/run-task.mjs format

qg *args: build
  @node {{qg_cli}} {{args}}

# Build once before independent checks read the generated packages.
ci: build && _verify _pack

[parallel]
_verify: _rules _biome _lint-content _package-tests _script-tests

_rules:
  @node {{qg_cli}} check --full --rules-only

_biome:
  @node node_modules/@biomejs/biome/bin/biome check .


_lint-content:
  @pnpm run lint-content
_package-tests:
  @node --test --test-reporter=./packages/test-adapter-node-test/dist/node-test-reporter.mjs packages/*/dist/**/*.test.js

_script-tests:
  @node --test --test-reporter=./packages/test-adapter-node-test/dist/node-test-reporter.mjs scripts/*.test.mjs

_pack:
  @node scripts/run-task.mjs pack

# Run the dependency audit separately from the gate.
audit:
  @pnpm audit

# Run the same non-publishing gate used by Native DIM.
release-check: ci

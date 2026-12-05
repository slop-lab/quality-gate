# Quality Gate repository

## Overview

### Purpose

Develop and validate the Quality Gate CLI, rules, and check adapters.

### Rationale

The workspace exercises the same package interfaces that downstream projects use.

### Responsibilities

Keep source checks, package previews, and the example projects aligned.

### Implementation

Start with `docs/repository-checks.md` for the local commands and CI stages.

## Directories

- `.dim/`: Native DIM source CI jobs and internal prerelease recipe.
- `docs/`: User and contributor documentation.
- `examples/`: Runnable projects demonstrating rules and check adapters.
- `packages/`: Published CLI, libraries, and adapters.
- `scripts/`: Repository tools and integration tests.
- `spec/`: Unapproved specifications and review inventory.

## Files

- `.editorconfig`: Editor defaults.
- `.markdownlint-cli2.yaml`: Markdown lint policy.
- `.qg.yaml`: Repository rules and shared checks.
- `biome.json`: Formatting and lint policy.
- `cspell.json`: Spelling policy.
- `justfile`: Local build, test, and release preview commands.
- `mise.toml`: Tool version pins.
- `tsdown.config.ts`: Package build and export configuration.

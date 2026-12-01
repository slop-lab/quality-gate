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

## Files

- `.dim/`: Native DIM source CI jobs and internal prerelease recipe.
- `.editorconfig`: Editor defaults.
- `.gitattributes`: Repository line endings.
- `.gitignore`: Local and generated paths excluded from Git.
- `.markdownlint-cli2.yaml`: Markdown lint policy.
- `.qg.yaml`: Repository rules and shared checks.
- `LICENSE`: Repository license.
- `README.md`: Project entry point.
- `biome.json`: Formatting and lint policy.
- `cspell.json`: Spelling policy.
- `docs/`: User and contributor documentation.
- `examples/`: Runnable projects demonstrating rules and check adapters.
- `justfile`: Local build, test, and release preview commands.
- `mise.toml`: Tool version pins.
- `package.json`: Workspace metadata and dependencies.
- `packages/`: Published CLI, libraries, and adapters with their own tests.
- `pnpm-lock.yaml`: Resolved dependency graph.
- `pnpm-workspace.yaml`: Workspace roots and dependency policy.
- `scripts/`: Repository tools and integration tests.
- `spec/`: Unapproved specifications and review inventory.
- `tsconfig.base.json`: Shared TypeScript compiler settings.
- `tsconfig.json`: TypeScript solution projects.
- `tsconfig.scripts.json`: Type checking for repository scripts.
- `tsdown.config.ts`: Package build and export configuration.

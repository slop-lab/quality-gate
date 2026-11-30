<!-- akb-spec:format:v1 -->

# Workspace operations and distribution

Review pending. Evidence and decisions: [review inventory](review-inventory.md).

<!-- akb-spec:v1:workspace-package-discovery -->
## Workspace package discovery

Build package discovery must use direct child directories containing `package.json`, including unreadable or malformed manifest contents as candidates rather than skipping them based on the contents. A directory with only old build output and no manifest must not become a build target.
<!-- /akb-spec:v1:workspace-package-discovery -->

<!-- akb-spec:v1:workspace-build-order -->
## Workspace build order

`node scripts/run-task.mjs build`, also the default task, must first clean workspace output, then force TypeScript project builds, then run `tsdown`. A failing step must stop later steps and report the failed command and captured output. Task names and argument counts outside the supported syntax must fail before invoking any tool.
<!-- /akb-spec:v1:workspace-build-order -->

<!-- akb-spec:v1:workspace-build-exports -->
## Workspace build outputs

The bundle configuration must build one Node 24 ESM entry and declarations per discovered package, with the Node test reporter as an additional export of the Node test adapter. It must leave dependencies external and preserve the tests already compiled to `dist` by TypeScript.
<!-- /akb-spec:v1:workspace-build-exports -->

<!-- akb-spec:v1:workspace-task-dispatch -->
## Workspace maintenance tasks

`run-task.mjs install` must use the frozen pnpm lockfile. `format` must run Biome in write mode and print `OK` only on success. `pack` must preview workspace package contents using npm dry-run and omit the root package. These tasks must run from the repository root, not from the caller directory.
<!-- /akb-spec:v1:workspace-task-dispatch -->

<!-- akb-spec:v1:workspace-bootstrap -->
## Local bootstrap order

`just bootstrap` must install dependencies, build the workspace, and only then attempt to install the pre-commit hook from the built CLI. A failed prerequisite must stop bootstrap before hook installation.
<!-- /akb-spec:v1:workspace-bootstrap -->

<!-- akb-spec:v1:workspace-test-recipes -->
## Local test recipes

`just test` must build first and run compiled package tests plus script tests with the packaged Node reporter. `just test-examples` must also build first but run only the example integration test scripts through the same reporter.
<!-- /akb-spec:v1:workspace-test-recipes -->

<!-- akb-spec:v1:workspace-release-preview -->
## Release preview order

`just release-check` must run `just ci`. The gate builds once, then runs a full rule scan, working-tree Biome validation, package and script tests, and a dependency audit in parallel. The npm dry-run pack must follow these checks because prepack writes build output. Neither recipe must invoke npm publish.
<!-- /akb-spec:v1:workspace-release-preview -->

<!-- akb-spec:v1:workspace-publish-stop -->
## Publish failure boundary

The release script must accept only an optional `--dry-run`, forward it to each npm invocation, and publish its explicit package list sequentially with public access. It must report the first failed workspace and stop with the child status or 1 if no status is available. It must not retry or roll back already attempted workspaces automatically.
<!-- /akb-spec:v1:workspace-publish-stop -->

<!-- akb-spec:v1:workspace-ci-snapshot -->
## Native runner input

The native `source` job must invoke the source script in the supplied repository directory. The script must reject an existing `.git` entry, including a link, before installing prerequisites or creating Git state. From the tracked-source snapshot it must initialize a temporary Git context in that directory and force-add all supplied paths, including ones matching ignores.
<!-- /akb-spec:v1:workspace-ci-snapshot -->

<!-- akb-spec:v1:workspace-ci-toolchain -->
## Native runner toolchain

The native source script must verify downloaded Node, pnpm, just, Python, and Rust archives against the recorded Linux x86-64 SHA-256 digests before unpacking them. It must use a private temporary tool and pnpm store directory with exit cleanup. After a frozen dependency install it must run `just ci`; tool acquisition or setup failure must stop the job.
<!-- /akb-spec:v1:workspace-ci-toolchain -->

<!-- akb-spec:v1:pnpm-shadow-cleanup -->
## pnpm shadow workspace cleanup

The lockfile rule must remove its temporary shadow workspace after either successful validation or a failed tool invocation. A nonzero pnpm exit must report an error on `pnpm-lock.yaml` with exit code, stdout, and stderr. A spawn or read exception must fail validation, not be interpreted as an unchanged lockfile.
<!-- /akb-spec:v1:pnpm-shadow-cleanup -->

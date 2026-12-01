# Publishing QG packages

<!-- cspell:words mktemp userconfig globalconfig -->

This runbook publishes changed public packages and their dependents from one
reviewed Git commit. Packages are versioned independently; internal dependencies
use exact npm versions so npm can publish them directly. The repository root
(`@this-project/qg-repo`) is private. pnpm is used to reproduce the development
installation from the checked-in lockfile.

For internal candidates, use the procedure below. The rest of this runbook is
for public releases only.

## Internal prerelease: direct-438

Build the reviewed work commit based on
`bdf04fd1e740fc21e1b1f14f4cad9dd2b2a3e9f2`. Do not use the public release
script, public registry, public Git remote, or source CI bootstrap for this
run. Only the normal work-branch handoff is in scope. No publish, tag, merge,
or protected ref change is part of preparation.

### Package and inspect

Use Node.js 24 or later and the pinned pnpm from the repository. Provision
dependencies and the audit service through approved internal routes or caches.
Use an environment with public egress blocked. Keep the frozen lockfile and
all existing release checks; missing dependencies or audit access block release.
Run from a clean checkout of the intended commit:

```sh
node scripts/pack-internal.mjs --plan
pnpm install --frozen-lockfile
just release-check
artifacts=$(mktemp -d)
node scripts/pack-internal.mjs "$artifacts"
```

The plan lists all 19 packages, archive names, and exact dependency pins in
runtime dependency order. Each archive advances the source patch and adds
`-internal.438`. No source manifest, workspace lockfile, or public package is
changed. Package names below share the `@slop-lab/` scope.

| Packages | Version | Internal runtime dependencies |
| --- | --- | --- |
| `qg-core` | `0.1.2-internal.438` | None |
| `qg-rules-files`, `qg-rules-git`, `qg-check-runner` | `0.1.2-internal.438` | `qg-core` at `0.1.2-internal.438` |
| `qg-rules-recommended` | `0.1.2-internal.438` | `qg-core`, `qg-rules-files`, `qg-rules-git` at `0.1.2-internal.438` |
| `qg` | `0.1.2-internal.438` | `qg-core`, `qg-rules-recommended`, `qg-check-runner` at `0.1.2-internal.438` |
| `qg-check-cargo`, `qg-check-jest`, `qg-check-node-test`, `qg-check-unittest`, `qg-check-vitest`, `qg-rule-testing`, `qg-rules-akb`, `qg-rules-cspell`, `qg-rules-js`, `qg-stdin-adapter` | `0.1.1-internal.438` | `qg-core` at `0.1.2-internal.438` |
| `qg-rules-biome`, `qg-rules-eslint`, `qg-rules-prettier` | `0.1.1-internal.438` | `qg-core` at `0.1.2-internal.438`; `qg-stdin-adapter` at `0.1.1-internal.438` |

The unchanged gate runs the normal `prepack` builds. The internal tool stages
only built distribution files, the manifest, README, and license. It does not
run source build scripts again inside the staged package. It compares the
offline pack dry run to the real archive by file list and integrity. Review
`plan.json`, `pack.json`, and the archives from the same source commit. Reject
missing entrypoints, tests, `.env`, `.npmrc`, keys, credentials, or unexpected
files. Scan archive contents, including bundled code and source maps, with the
approved secret scanner before handoff. A path check is not a content scan.
Keep registry configuration, scanner logs, and credentials outside the archive
and Git. Do not include the private root package.
Archive manifests use a reserved, non-routable registry by default. Only the
approved operator route may supply a real write endpoint.

### Install the exact tarballs outside the workspace

Set `QG_INTERNAL_REGISTRY` to the operator-approved npm read URL, ending with
`/`. It must serve approved third-party dependencies too, unless those are
already in the offline cache. Use an authorized read-only npm user config at
`QG_READER_NPMRC`. The config must route `@slop-lab` to that same internal URL.
Run in a clean shell without inherited npm registry overrides or credentials.
No alternate registry, workspace links, or existing npm cache may mask failure.

```sh
set -eu
: "${QG_INTERNAL_REGISTRY:?approved internal npm read URL required}"
: "${QG_READER_NPMRC:?approved read-only npm config required}"
scratch=$(mktemp -d)
read_npm() {
  npm --registry="$QG_INTERNAL_REGISTRY" --userconfig="$QG_READER_NPMRC" \
    --globalconfig="$scratch/global.npmrc" --cache="$scratch/cache" "$@"
}
mkdir "$scratch/tarballs"
cd "$scratch/tarballs"
read_npm init -y
set --
for pkg in core check-runner rules-files rules-git rules-recommended; do
  set -- "$@" "$artifacts/slop-lab-qg-$pkg-0.1.2-internal.438.tgz"
done
read_npm install --save-dev --save-exact --no-audit --no-fund "$@" \
  "$artifacts/slop-lab-qg-0.1.2-internal.438.tgz"
read_npm ls --all
./node_modules/.bin/qg --help
```

All six QG entries in the lockfile must resolve to the local archives
with the versions and integrity in `pack.json`, with no workspace links, stable
QG fallback, or unrelated optional QG packages. Then exercise the CLI:

```sh
git init
printf '# Smoke\n' > README.md
printf '* text=auto eol=lf\n' > .gitattributes
./node_modules/.bin/qg hooks install
./node_modules/.bin/qg rules --format json > "$scratch/rules.json"
git add package.json package-lock.json README.md .gitattributes
./node_modules/.bin/qg run-hook pre-commit
./node_modules/.bin/qg check --full
```

Expect default Git and file rules and no optional JS rules. Use a second clean
consumer to install all 19 archives and exercise the optional JS preset and
test utility alongside the CLI:

```sh
mkdir "$scratch/optional"
cd "$scratch/optional"
read_npm init -y
read_npm install --save-dev --save-exact --no-audit --no-fund "$artifacts"/*.tgz
read_npm ls --all
git init
printf '# Optional smoke\n' > README.md
printf '* text=auto eol=lf\n' > .gitattributes
printf 'presets: [js]\n' > .qg.yaml
./node_modules/.bin/qg hooks install
printf 'export const value = 1;\n' > probe.js
if ./node_modules/.bin/qg check --full > "$scratch/js-check.log" 2>&1; then
  echo 'Expected the optional JS rule to reject probe.js' >&2
  exit 1
fi
grep -F 'js/require-ts-check' "$scratch/js-check.log"
printf '// @ts-check\nexport const value = 1;\n' > probe.js
./node_modules/.bin/qg check --full
node --input-type=module -e 'import {createFixture, runRule, assertDiagnostic} from "@slop-lab/qg-rule-testing"; if (![createFixture, runRule, assertDiagnostic].every(value => typeof value === "function")) process.exitCode = 1'
```

### Authorized operator only: mirror delivery and consumer acceptance

Do not run these writes from the preparation workspace. Verify the mirror
binding, write approval for the full source SHA and all package names, and
unused versions before any write. A 403, a collision, an unexpected registry,
or missing authorization is a stop. Never republish different bytes for the
same name and version. Use a restricted `internal` channel, never `latest`.

On DIM, use the host's approved `npm-prerelease` registration flow. Run
`dim-npm-pre --help` on the approved operator environment and submit each
verified archive with the full source SHA, in `plan.json` order. The bridge
service URL is not itself a confirmed npm registry URL. Do not substitute an
npm publish against the bridge or try to acquire its credentials.

If the approved internal mirror explicitly offers npm-compatible writes, use
the following instead, from a clean operator shell with egress restricted to
the approved mirror. `QG_WRITE_NPMRC` must bind `@slop-lab` only to that mirror.
The `pack.json` integrity and local smoke receipts must match the actual files.

```sh
set -eu
: "${QG_INTERNAL_REGISTRY:?approved internal npm write URL required}"
: "${QG_WRITE_NPMRC:?approved mirror write config required}"
: "${artifacts:?verified archive directory required}"
operator_scratch=$(mktemp -d)
cd "$operator_scratch"
jq -r '.[].filename' "$artifacts/plan.json" > order
while IFS= read -r archive; do
  npm publish "$artifacts/$archive" --registry="$QG_INTERNAL_REGISTRY" \
    --userconfig="$QG_WRITE_NPMRC" --globalconfig="$operator_scratch/global.npmrc" \
    --access=restricted --tag=internal
done < order
```

After propagation, use a new directory and fresh npm cache under the actual
consumer identity (read-only), not the publisher identity. Using the read
configuration and function above, reset `scratch` to a fresh path first:

```sh
scratch=$(mktemp -d)
mkdir "$scratch/mirror"
cd "$scratch/mirror"
read_npm init -y
read_npm view @slop-lab/qg@0.1.2-internal.438 version dependencies dist.integrity --json
read_npm install --save-dev --save-exact --no-audit --no-fund @slop-lab/qg@0.1.2-internal.438
read_npm ls --all
./node_modules/.bin/qg --help
```

For acceptance, compare each target's mirror version and integrity with
`pack.json`. Confirm the lockfile only uses approved mirror URLs, the six
expected QG versions resolve without local links or tarballs, and the default
hook and rule checks pass as above. Repeat the optional check in its own clean
consumer with exact mirror pins from `plan.json` rather than local files. Keep
the source SHA, package versions, exit status, verified integrity, and sanitized
logs. A local tarball pass alone does not prove mirror install or read access.

The reported `setup-c` 403 is not accepted. Before any retest, have the mirror
owner check the effective registry route, scope, and read entitlement for that
consumer. With approval, do the exact-version metadata query and clean install
above in a disposable directory as that same consumer. Record which request
was denied (metadata or archive), HTTP status, package/version, and request ID
if available. Redact credentials and private headers. Do not switch identities,
reuse the publishing token, change policy, point to a public registry, or modify
the `setup-c` project to make it pass. Acceptance requires a fresh success under
the intended consumer identity; otherwise record the route as blocked.

### Preparation evidence

After the workspace dependencies became available, TypeScript and tsdown
built the packages. Lifecycle pack previews and internal dry runs covered all
19 packages. The internal archives matched their previews by SHA-512 and
file list. A local check found no credential files or common private-key and
token signatures in the 136 archive entries; this is not a full secret scan.

Clean npm consumers installed the six CLI archives and all 19 archives,
respectively. The lockfiles matched the exact local archive versions and
integrity values. Third-party packages came only from the internal cache.
CLI help, default rules, the pre-commit hook, and full checks passed. The
optional JS rule rejected the probe before the directive and passed after
it; the test utility exports loaded. The first full source gate run lacked
Cargo. The local retry used checksum-verified Rust tools. Node test subprocesses
are isolated from the source hook's Git index, so fixture repositories run
their checks against their own index. The dependency cache returned HTTP 405
for the audit endpoint; the full release gate is not accepted. No release
mirror write, mirror-backed install, or `setup-c` retest was performed.

## Transfer the release commit

On the machine where changes were committed, push the release branch before
switching machines:

```sh
git push origin main
```

On the publishing machine, install Git and [mise](https://mise.jdx.dev/), then
clone the repository or update an existing clean checkout:

```sh
git clone https://github.com/slop-lab/quality-gate.git
cd quality-gate
git rev-parse HEAD
git status --short
```

For an existing checkout, use `git pull --ff-only` on the release branch.
Compare `git rev-parse HEAD` with the release commit supplied during handoff;
check out that commit if the branch has moved. `git status --short` should be
empty. Publish all packages from this same commit.

## Install the toolchain and validate

Run from the repository root:

```sh
mise install
mise exec -- just bootstrap
mise exec -- just release-check
git status --short
```

`mise.toml` pins Node.js, pnpm, Just, and Biome. It also pins Python and Rust
for the consumer example tests.
Bootstrap installs from `pnpm-lock.yaml`, builds the packages, and installs this
clone's QG pre-commit hook. `release-check` uses `just ci`: build once, run
the full rule scan, Biome check, tests, and dependency audit in parallel,
then preview all public npm workspaces.

Repository rules also verify package release metadata and required companion
files. See [repository checks](repository-checks.md) for the policies exercised
by the release check.

Successful checks and tests print `PASS` without individual passing test names
or totals. Successful package previews also print `PASS`. Their detailed output
is shown on failure. To inspect the complete file lists explicitly, run:

```sh
mise exec -- npm pack --workspaces --dry-run --include-workspace-root=false
```

The package previews run each `prepack` script (`npm run build`) but do not
create a release or publish to a registry. Check that each preview contains
`package.json`, `README.md`, `LICENSE`, and the `dist/index.mjs` / type entry
points, and excludes test files and node_modules. A dry run does not establish
account permissions or reserve a package version. See [npm publish](https://docs.npmjs.com/cli/v11/commands/npm-publish/).

Before publishing, install the packed CLI and its unpublished runtime
dependencies in a temporary npm project outside this checkout. Pack QG, core,
the check runner, and the Git, file, and recommended rule packages. Verify
`npm ls @slop-lab/qg-check-runner` reports `0.1.1` under QG and run
`npx --no-install qg --help` there. Repeat the installation check below after
the registry release.

The source checkout should remain clean after validation. Fix and commit any
new change before publishing, then repeat validation on the release commit.

## Authenticate on the publishing machine

```sh
mise exec -- npm login --scope=@slop-lab --registry=https://registry.npmjs.org/
mise exec -- npm whoami --registry=https://registry.npmjs.org/
```

Use an account with publish permission for the `@slop-lab` scope. Complete the
browser login and any authentication challenge requested by npm. Keep account
credentials in the publishing machine's user configuration. See
[npm login](https://docs.npmjs.com/cli/v11/commands/npm-login/) and
[scoped public packages](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/).

Before starting the release, check whether the target versions already exist.
Check all eleven packages in this release.

```sh
mise exec -- npm view @slop-lab/qg-core@0.1.1 version --registry=https://registry.npmjs.org/
mise exec -- npm view @slop-lab/qg-rules-git@0.1.1 version --registry=https://registry.npmjs.org/
mise exec -- npm view @slop-lab/qg-rules-files@0.1.1 version --registry=https://registry.npmjs.org/
mise exec -- npm view @slop-lab/qg-rules-recommended@0.1.1 version --registry=https://registry.npmjs.org/
mise exec -- npm view @slop-lab/qg-check-runner@0.1.1 version --registry=https://registry.npmjs.org/
mise exec -- npm view @slop-lab/qg-check-node-test@0.1.0 version --registry=https://registry.npmjs.org/
mise exec -- npm view @slop-lab/qg-check-unittest@0.1.0 version --registry=https://registry.npmjs.org/
mise exec -- npm view @slop-lab/qg-check-jest@0.1.0 version --registry=https://registry.npmjs.org/
mise exec -- npm view @slop-lab/qg-check-vitest@0.1.0 version --registry=https://registry.npmjs.org/
mise exec -- npm view @slop-lab/qg-check-cargo@0.1.0 version --registry=https://registry.npmjs.org/
mise exec -- npm view @slop-lab/qg@0.1.1 version --registry=https://registry.npmjs.org/
```

A registry 404 is expected for a version not yet published. Authentication,
permission, and network errors need to be resolved separately. If a version
already exists, follow the partial release guidance below before proceeding.

## Publish in dependency order

Run the release script from the repository root. It publishes one workspace at
a time to the public npm registry and stops at the first failed publish. After
each successful publish it proceeds to the next workspace, since registry
reads may lag behind writes.

| Package | Purpose |
| --- | --- |
| `@slop-lab/qg-core@0.1.1` | Exports versioned plugin fingerprints and extensible recheck triggers |
| `@slop-lab/qg-rules-git@0.1.1` | Rejects ignored files that remain tracked |
| `@slop-lab/qg-rules-files@0.1.1` | Contains file-reference plugins and Markdown table fixes |
| `@slop-lab/qg-rules-recommended@0.1.1` | Enables the new Git, Markdown, and source-reference rules |
| `@slop-lab/qg-check-runner@0.1.1` | Exports `collectCheckArtifacts` for the CLI |
| `@slop-lab/qg-check-node-test@0.1.0` | Node test adapter, command helper, and reporter |
| `@slop-lab/qg-check-unittest@0.1.0` | Python test adapter |
| `@slop-lab/qg-check-jest@0.1.0` | Jest test adapter |
| `@slop-lab/qg-check-vitest@0.1.0` | Vitest test adapter |
| `@slop-lab/qg-check-cargo@0.1.0` | Cargo test adapter and output discovery |
| `@slop-lab/qg@0.1.1` | Pins the new check runner and recommended rules |

```sh
mise exec -- node scripts/publish-release.mjs
```

The default dist-tag is `latest`. Preview the publish operations with:

```sh
mise exec -- node scripts/publish-release.mjs --dry-run
```

After the full release propagates, verify the CLI's version, dist-tag, and
runtime dependencies:

```sh
mise exec -- npm view @slop-lab/qg@0.1.1 version dependencies engines license --json --registry=https://registry.npmjs.org/
mise exec -- npm view @slop-lab/qg dist-tags --json --registry=https://registry.npmjs.org/
```

## Verify installation outside the workspace

Use Node.js 24 or later in a fresh directory outside this repository. These
examples use a POSIX shell; create the equivalent files on other shells.

```sh
mkdir qg-release-smoke
cd qg-release-smoke
npm init -y
git init
printf '# Smoke\n' > README.md
printf '* text=auto eol=lf\n' > .gitattributes
npm install --save-dev @slop-lab/qg@0.1.1 --registry=https://registry.npmjs.org/
npm ls @slop-lab/qg-check-runner
npx qg --help
npx qg hooks install
npx qg rules --format json
git add package.json package-lock.json README.md .gitattributes
npx qg run-hook pre-commit
npx qg check --full
```

The default rule list should contain Git/file checks, without JS, package-manager,
external-tool, or TypeScript fixture rules. JS/test rule packages should not be
installed as CLI runtime dependencies.

Verify optional presets separately:

```sh
npm install --save-dev @slop-lab/qg-rules-js@0.1.0 --registry=https://registry.npmjs.org/
printf 'presets: [js]\n' > .qg.yaml
npx qg rules --format json
printf 'export const value = 1;\n' > probe.js
npx qg check --full
```

The last command should fail with `js/require-ts-check`, demonstrating that the
optional JS preset is active. Add its required directive and check again:

```sh
printf '// @ts-check\nexport const value = 1;\n' > probe.js
npx qg check --full
npm install --save-dev @slop-lab/qg-core@0.1.1 @slop-lab/qg-rule-testing@0.1.0 --registry=https://registry.npmjs.org/
node --input-type=module -e 'import {createFixture, runRule, assertDiagnostic} from "@slop-lab/qg-rule-testing"; console.log(typeof createFixture, typeof runRule, typeof assertDiagnostic)'
```

The utility export check should print `function function function`. See the
[test utility guide](../packages/rule-testing/README.md) for custom-rule test
examples, and the [CLI guide](cli.md) for hook commands and preset configuration.

## Resume a partially completed release

Record which packages succeeded. Query their target-version metadata and compare
with the intended release. Continue from the first unpublished package only if
all already-published packages came from the same release content. Run the
remaining publishes individually in the order listed above. For example, if
the check runner is the first unpublished package, start with:

```sh
mise exec -- npm publish --workspace @slop-lab/qg-check-runner --access public --registry=https://registry.npmjs.org/
```

A published name/version cannot be overwritten or reused, even after unpublish.
If incorrect content was published, prepare a new release version and update
internal exact dependency versions and the lockfile before continuing. See
[npm's version rules](https://docs.npmjs.com/cli/v11/commands/npm-publish/#description).

After registry and installation verification, record the released Git commit
in your release notes. Git tags, remote pushes, and npm publishing are separate
operations; the validation commands above do not perform them.

To verify the optional CSpell plugin in a fresh consumer project:

```sh
npm install --save-dev @slop-lab/qg-rules-cspell@0.1.0 --registry=https://registry.npmjs.org/
```

Add `ruleModules: ["@slop-lab/qg-rules-cspell"]` to the root configuration and
enable `external/cspell`. It does not require a `js-directives` preset or a CSpell CLI
installation. See the [CSpell plugin guide](../packages/rules-cspell/README.md).

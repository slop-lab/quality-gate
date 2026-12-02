# Publishing QG packages

<!-- cspell:words mktemp userconfig globalconfig -->

This runbook publishes changed public packages and their dependents from one
reviewed Git commit. Packages are versioned independently; internal dependencies
use exact npm versions so npm can publish them directly. The repository root
(`@this-project/qg-repo`) is private. pnpm is used to reproduce the development
installation from the checked-in lockfile.

For internal candidates, use the procedure below. The rest of this runbook is
for public releases only.

## DIM internal prerelease

Use a fresh checkout of the reviewed commit in the approved DIM producer
workspace. Set `sha` to the full reviewed SHA before running these commands.
Use Node.js 24 or later, the pinned pnpm, and approved internal dependency
and audit routes. Keep public egress blocked. An unavailable audit or a failed
check blocks acceptance; the artifact smoke below is not a release gate pass.

### Automatic registration from protected commits

DIM reads `.dim/npm-prerelease.json` on protected revisions. Its recipe runs
`scripts/pack-dim-prerelease.mjs` in the clean source checkout, installs the
locked dependencies through `DIM_NPM_BUILD_MIRROR`, and builds all packages.
The recipe fetches the exact pnpm tarball from that mirror without consulting
the pnpm package metadata, and verifies its SHA-256 against the same pin that
source CI uses in `.dim/pnpm-toolchain.json`. pnpm 11 uses
`PNPM_CONFIG_REGISTRY` for the locked install. The sandbox has no public
network route; a cold cache still needs the builder's read-only mirror.
The script uses `DIM_NPM_SOURCE_SHA` for the versions and `gitHead` and puts
only `.tgz` files in the empty directory at `DIM_NPM_OUT`. It does not publish
or use registry credentials. Replaying the recipe for the same commit with
the same toolchain should produce identical archive bytes.

On failure the recipe emits a final stderr line with a fixed stage and an
allowlisted error code (or `UNKNOWN`); it does not forward child logs. DIM
versions that permit only legacy npm code lines still redact the stage line.

The manual pack procedure below also produces the metadata used by the local
consumer checks. It does not register anything.

### Package and inspect

```sh
set -eu
: "${sha:?set the full reviewed SHA}"
node scripts/pack-internal.mjs "$sha" --plan
pnpm install --frozen-lockfile
just release-check
artifacts=$(mktemp -d)
node scripts/pack-internal.mjs "$sha" "$artifacts"
```

Use `jq -r '.[] | [.name, .version] | @tsv' "$artifacts/plan.json"` for
the exact package list. The dependency fields in that same file are the
pins to compare against the packed manifests.

Do not reuse distribution outputs from another checkout or commit. The pack
tool requires clean `HEAD` at `sha`. It stages only the built distribution
files, manifest, README, and license outside the checkout. In that stage it
appends `-pre` plus the first 12 lowercase SHA characters to each tracked base
version and sets `package/package.json` `gitHead` to the full SHA. It pins
same-owner dependencies to the sibling archive's exact version, including
optional, peer, and development dependencies. Stable source manifests and the
workspace lockfile do not change.
Archive file modes are fixed: executables are `0755`, other files are `0644`.

`plan.json` lists all 19 archives and exact pins in runtime dependency order.
The six packages in the `setup-c` CLI closure are `@slop-lab/qg`,
`@slop-lab/qg-core`, `@slop-lab/qg-check-runner`, `@slop-lab/qg-rules-files`,
`@slop-lab/qg-rules-git`, and `@slop-lab/qg-rules-recommended`. Each uses base
`0.1.1` for this candidate. The plan also lists the remaining check adapters,
rule packages, test utility, and stdin adapter with their own base versions.

Compare each archive with `pack.json` and its dry-run file list. Check the
actual packed manifest for `name`, `version`, `gitHead`, and exact sibling
pins. Reject missing entrypoints, unexpected files, the private workspace
root, tests, `.env`, `.npmrc`, and `node_modules`. Scan archive contents,
including source maps, with the approved secret scanner. Keep registry
config, logs, and credentials out of Git and the archives.

### Refresh a consumer from local archives

For a local-only handoff, build at the clean reviewed `sha` with the pinned
pnpm: run `node scripts/run-task.mjs install`, then
`node scripts/run-task.mjs build`, then `node scripts/pack-internal.mjs "$sha"
"$artifacts"` into an empty directory outside the source checkout. Inspect the
output as above. This does not require a DIM registration or release gate pass.

Run the refresh from the consumer npm root, preferably in a disposable
worktree for review. Start with a clean shell, no npm write credentials, and
approved third-party dependencies and CA settings. Set `qg_source` to the
absolute path to this Quality Gate tooling checkout, `artifacts` to the
pack output, and `sha` to the full source commit. Pass the QG packages used
by the consumer's presets, `ruleModules`, and check adapters. The helper always
includes the CLI and walks exact internal runtime, optional, and peer pins.
The `js`, `js-directives`, and `js-test-fixtures` presets need `qg-rules-js`.

Plaitformer and Router4u use `vendor/quality-gate` and the providers in the
example below. Wikai uses `.dim/quality-gate`; pass `@slop-lab/qg-rules-js`,
`@slop-lab/qg-rules-biome`, and `@slop-lab/qg-rules-prettier` instead.
For the `setup-c` CLI-only smoke, omit all provider arguments and expect six
archives. External checks and tools are separate consumer dependencies.

```sh
set -eu
: "${QG_DEPENDENCY_CACHE:?set the approved third-party npm route}"
vendor=vendor/quality-gate
node "$qg_source/scripts/pack-internal-install.mjs" prepare "$vendor" \
  "$artifacts" "$sha" @slop-lab/qg-rules-js @slop-lab/qg-rules-akb

scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
local_npm() {
  npm --registry="$QG_DEPENDENCY_CACHE" --userconfig="$scratch/user.npmrc" \
    --globalconfig="$scratch/global.npmrc" "$@"
}
local_npm install --package-lock-only --include=dev --ignore-scripts \
  --no-audit --no-fund --cache="$scratch/lock-cache"
node "$qg_source/scripts/pack-internal-install.mjs" verify "$vendor"
local_npm ci --include=dev --ignore-scripts --no-audit --no-fund \
  --cache="$scratch/install-cache"
local_npm ls --all
./node_modules/.bin/qg rules --format json
```

Do not point the entire `@slop-lab` scope at a closed port during a consumer
refresh. Plaitformer also depends on `@slop-lab/part` and `@slop-lab/part-plugins`;
when npm needs their metadata, closing that scope breaks lock generation.
Without a scope override, npm uses `QG_DEPENDENCY_CACHE`. If the project has
a scope override, ensure it routes those non-QG packages to their approved read
origin. If needed, use a process-only npm scope override to that origin, without
editing npm config or changing credentials or TLS policy.

QG is installed from exact `file:` pins independently of that scope route.
The lock check rejects registry URLs, links, version or integrity mismatches,
and extra QG copies. Keep the existing consumer lockfile to retain unrelated pins.
Review both npm file diffs and the configured rules. Remove superseded vendored
tarballs that are no longer referenced, then commit the selected tarballs,
`provenance.json`, `package.json`, and `package-lock.json` together. Subsequent
checkouts only need the committed tarballs and `npm ci --ignore-scripts`.

Run the archive regression from the tooling checkout with `QG_LOCAL_ARCHIVES`
set to the absolute pack output and `QG_DEPENDENCY_CACHE` set as above:

```sh
node --test scripts/pack-internal-install.test.mjs
```

To run just the CLI-only consumer smoke with the same environment:

```sh
node --test --test-name-pattern=setup-c scripts/pack-internal-install.test.mjs
```

The `setup-c` smoke installs the six-archive closure in an empty project with
the scoped registry unreachable. It is not a checkout of `setup-c` and does
not use or test that consumer's mirror permissions.

The real-archive cases use fresh npm caches, exercise both vendor directories,
and check QG's staged Markdown diagnostics. The QG-only cases close the scope
route to prove archive independence. The Plaitformer case also resolves and
installs its two non-QG packages in that scope through the dependency route.
These tests do not run external tools.

All three reviewed consumer snapshots used source commit
`019f454ab47da25aa3bbb1eb931c67868afabd98`. For example, their CLI pin was
`@slop-lab/qg@0.1.1-pre019f454ab47d`. Their local installs do not establish
private-registry access. The historical `setup-c` HTTP 403 is unresolved: the
denied request (metadata or tarball) and authorization cause are unknown. The
HTTP 404 observed for the newer exact version is a separate result, not a
reproduction or resolution of the 403.

### Register through DIM and verify consumer access

Only the enrolled producer may run the DIM command after review and a passing
release gate. Confirm the workspace binding, exact archive bytes, and source
SHA before any registration. Do not run registration as part of preparation or
from Native CI. Stop on a 403 or 409. An identical retry must reuse the same
archive bytes and SHA. Record the response's archive URL and integrity; a URL
is evidence, not a dependency specifier.

```sh
set -eu
: "${sha:?set the full reviewed SHA}"
: "${artifacts:?set the verified archive directory}"
order=$(mktemp)
jq -e --arg sha "$sha" 'length == 19 and all(.[]; .gitHead == $sha)' "$artifacts/plan.json" > /dev/null
jq -r '.[].filename' "$artifacts/plan.json" > "$order"
while IFS= read -r archive; do
  tgz="$artifacts/$archive"
  dim-npm-pre register "$tgz" "$sha"
done < "$order"
rm "$order"
```

After registration, run the read checks from a disposable consumer npm root.
Use the approved private HTTPS read origin for `@slop-lab`, its trusted CA,
and only the intended consumer read configuration. Keep public egress blocked
and set `QG_DEPENDENCY_CACHE` to the approved third-party route. These commands
do not configure credentials or modify either registry.

```sh
set -eu
: "${QG_PRERELEASE_READ_ORIGIN:?set the approved private HTTPS read origin}"
: "${QG_DEPENDENCY_CACHE:?set the approved third-party npm route}"
version=$(jq -er --arg sha "$sha" \
  '.[] | select(.name == "@slop-lab/qg" and .gitHead == $sha) | .version' \
  "$artifacts/plan.json")
spec="@slop-lab/qg@$version"
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
mirror_npm() {
  env "npm_config_@slop-lab:registry=$QG_PRERELEASE_READ_ORIGIN" \
    npm --registry="$QG_DEPENDENCY_CACHE" --fetch-retries=0 "$@"
}
mirror_npm view "$spec" version dist.tarball dist.integrity --json \
  --cache="$scratch/metadata-cache"
```

Require the exact version and registered archive integrity in the metadata.
Then generate the lockfile in the same disposable consumer root:

```sh
mirror_npm install --save-dev --save-exact --package-lock-only \
  --no-audit --no-fund --cache="$scratch/lock-cache" "$spec"
```

Before installing, check all six QG entries in the lockfile against the
exact versions in `plan.json`, integrity in `pack.json`, and the approved
archive origins. Reject duplicate QG entries, fallback origins, local links,
or a dist-tag, URL, or `file:` dependency specifier for QG.

```sh
mirror_npm ci --include=dev --no-audit --no-fund --cache="$scratch/install-cache"
mirror_npm ls --all
./node_modules/.bin/qg rules
```

Confirm the installed QG manifests report the expected versions and full
`gitHead`. Stage a broken Markdown link with `docs/valid-reference` enabled.
Require that rule to fail on the broken link and pass after repairing it.
Keep the full SHA, versions, integrity, exit status, and sanitized logs.

For the reported `setup-c` 403, keep acceptance blocked. Ask the mirror owner
to confirm the effective read origin and allowlist for that consumer. Under
the intended consumer route and TLS policy, check exact-version metadata
first, including any transitive package named in a lock failure. Then run
the clean locked install in a disposable copy, not in the project. Report
whether metadata or archive fetch failed, the package/version, status, and
request ID if present. Do not switch identities, weaken TLS or permissions, or
change `setup-c` to make the install pass. Live registration and acceptance
are tracked separately in case #440.

### Gate evidence

The earlier candidate audit returned HTTP 405 from the internal dependency
cache. Audit remains unverified for that candidate; local archive and CLI
checks cannot clear it. For each new SHA, record the actual release check,
archive inspection and secret scan, local consumer smoke, audit, and mirror
consumer outcomes separately. Mark checks that did not run as unverified.
No live registration or `setup-c` mirror retest is part of preparation.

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
the full rule scan, Biome, Markdown lint, and package and script tests in
parallel, then preview all public npm workspaces.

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

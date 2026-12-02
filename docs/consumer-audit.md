# Quality Gate consumer audit

<!-- cspell:words preea longcut lrad novail tailnet scrcpy codyssey daiw laaj lllllrad tutair -->

Ticket 552. QG baseline: `0e77967` on `main`; the enrolled repository had
no `development` ref. The Native Git catalog exposed 35 other repositories.
For each, select `development` when present, otherwise `main`. The table
records checked-in manifests, lockfiles, rule settings and nearby Git history;
it does not imply that installation or CI passed. Versions are CLI pins unless
noted otherwise. Each row refers to the `main` **repository**, not necessarily
the `main` branch.

## Confirmed consumers

| Project | Branch at commit | QG pin or bundle | Notable policy differences and exceptions |
| --- | --- | --- | --- |
| `adaptive-avatar-style-explorer` | `main` `90ac252` | `0.1.1-preea3f0dd5` | CI tool directory; Korean and typography allowance. Five path-specific line ceilings; `ea7b9d6` raised two. |
| `akb` | `development` `086f954` | `0.1.1-preea3f0dd5` | Full scan; generated reports, caches, build trees and environment files; preserves `.env.example`. Package-name and Git placeholder rules also carry directory lists. |
| `blocks` | `development` `f29f9f6` | `0.1.0` | Custom provider and Biome format; fixture-copy selector adds `.test.mjs` and `-browser.mjs`; lint, build, tests and packaging remain separate checks. |
| `dcm` | `development` `292092c` | `0.1.1` under `web` | Explicit generated `Cargo.lock` and parser lock; doc and source reference checks enabled. |
| `desktop-environment` | `main` `6e17a69` | `0.1.1-preea3f0dd5` | CI tool directory; explicit `Cargo.lock`, Korean and typography allowance. |
| `dim` | `development` `4da478d` | Reviewed `ea3f0dd5` installer, QG `0.1.1` packages; separate `5fb2486f` inventory pilot | The installer is not equivalent to public `0.1.1`, per its provenance notes. Explicit source policy bypasses CLI discovery. Pilot enables inventory warnings only for three directories and is not routine CI. |
| `dxb` | `development` `dc6f20f` | `0.1.1` | `679642e` added `Cargo.lock` alongside `target/**`. Nested Korean policy disables table row-number checking only for byte-preserved `design.md`. |
| `knowledge-atlas` | `main` `4db231e` | `0.1.1-preea3f0dd5` | `c0e5458` added artifact patterns, repeated output excludes for path rules, broader line lengths by file type, and a registry file line ceiling. |
| `longcut` | `main` `20edf1c` | `0.1.1` | Full scan; explicit `Cargo.lock` and generated PNG artifacts; package-scope and companion checks. |
| `lrad-cc` | `development` `88cd8df` | `0.1.1` | Three path-specific ceilings above its 500-line limit; `adef662` raised `server.ts` from 598 to 626. `88cd8df` added the exact browser-test archive to generated inputs. |
| `novail` | `development` `9d838ce` | `0.1.1` | `48c5a36` added `js/require-ts-check` as error with 113 named legacy `.mjs` files capped at warning, while retaining lint and type checks. |
| `part` | `main` `023e2da` | `0.1.1` | Generated preview and artifacts; one observed Markdown character suppression; separate JS type and architecture checks. |
| `piu-video-analyzer` | `development` `7df66f9` | `0.1.1`, patched by pnpm | Patch skips five directory names during nested config discovery. Local wrapper supplies declared tarballs to the pnpm shadow workspace. Source check timeout rose from 540,000 to 1,200,000 ms in `67967c7`. |
| `plaitformer` | `main` `4d59d02` | Local `0.1.1-pre0e77967f5b7b` archives | Full scan with AKB spec, directory inventory and fixture checks enabled; no rule-off override in the selected config. |
| `router4u` | `main` `9462bfd` | Local `0.1.1-pre019f454ab47d` archives | AKB and inventory rules enabled; explicit Markdown-link mode, no rule-off override. |
| `tailnet-scrcpy-android-vm-manager` | `main` `3334944` | `0.1.1-preea3f0dd5` | CI tool directory; automatic hook installation off, Git hygiene and document checks on. |
| `wikai` | `main` `3a81139` | Local `0.1.1-pre019f454ab47d` archives | Formatter file-type split and output-directory excludes; inventory, references and fixture checks enabled. CSS lint findings belong to the shared Biome check, not QG's formatter adapter. |
| `work-hub` | `development` `70e9d1e` | `0.1.0` at root; `0.1.1-preea3f0dd5` under `.dim/qg` | Full scan; generated runtime DB, caches, dependency checkout and reports; separate source check. |

Hook **installation** settings are not evidence that CI checks are off. Path
ceilings, language allowances, generated artifacts and legacy severity caps
serve different purposes. In particular, a raised ceiling on authored source
is not a generated-output false positive. The explicit `Cargo.lock` patterns
match a classification already built into this QG baseline; no consumer pin
was changed to test removal of those patterns.

## False positive and missed defect

- **Nested policy discovery:** The analyzer's patch README explains that
  traversing ignored `.local` builds and temporary output can race publication
  and cleanup. Even at the QG baseline, a malformed `.qg.yaml` under ignored
  output aborts CLI config loading; a valid one could silently change rule
  settings. Automatic nested discovery now uses Git-visible working-tree
  paths. Tracked policies, including force-added files under ignored directories,
  and local policies not ignored by Git still apply. Explicit config selection,
  rule defaults and staged config sourcing are unchanged.
- **Patch-only lockfile drift:** The analyzer declares `patchedDependencies`
  in `pnpm-workspace.yaml`; its lockfile records the patch hash. The old changed
  scan triggered on manifests and the workspace or lockfile, not the patch.
  With a local tarball and no registry downloads, changing only patch bytes
  changed the hash produced by pnpm. The rule now recognizes declared patch
  paths (including rename origins) from the selected snapshot. The regression
  test verifies that an unstaged correction cannot hide stale staged lock data.
  Unrelated patches do not trigger validation.

## Not verified

- No QG config or active QG invocation was identified in the selected refs of
  `ci-capacity-smoke` (both repositories), `codyssey` (both repositories),
  `contents`, `daiw`, `laaj-studio`, `live-production`,
  `lllllrad-stream-environment` (both repositories), `manifest-example` (both
  repositories), `rss`, `setup-c`, `tutair`, and `web-import-example/dim`.
  This does not exclude untracked, operator-provisioned or older configurations.
  `web-import-example/hello-world` has neither requested branch.
- No consumer hooks, tool installs, CI jobs or builds were run. Registry access,
  historical `setup-c` HTTP 403, DIM installer equivalence and usable published
  replacements for local archives were not independently verified. History
  inspection was shallow; absence of a recent exception change is not proof
  that one never occurred.

## Ticket 496: pinned adoption reports

Read the three pinned snapshots through DIM's read-only Git route.

| Snapshot and report | Reproduction result |
| --- | --- |
| Plaitformer `06c6eddd`, `docs/quality-gate.md` | The pinned QG `019f454a` reports `files/max-lines` on the 1,673-line `Cargo.lock` and `files/max-bytes` on a 1,000,001-byte file under ignored `build/`. The current CLI reports neither. |
| Router4u `9462bfd7`, `docs/validation.md` | The pinned QG reports `files/max-bytes` on a 1,000,001-byte file under ignored `.tools/`; the current CLI reports none. |
| Wikai `4f250354`, `docs/QG-CSS-REPRO.md` | Biome 2.5.14 reports both original CSS cases. Debian Chromium shows that the unsafe fix reveals a hidden entry and that the pinned heading selector misses the title inside a header. The [corrected selectors](external-tools.md#css-lint-findings-in-shared-checks) pass the lint and browser fixtures. |

The scan fixes are already on QG `main`: Git-aware full scans retain tracked
and non-ignored working-tree inputs, and `Cargo.lock` is classified as generated.
The pinned npm lockfiles and archives installed in disposable test directories.
On a fresh lock, the former runbook's closed scope broke resolution of
Plaitformer's non-QG packages; see [local archive refresh](publishing.md#refresh-a-consumer-from-local-archives).

These are fixture and installation checks, not complete consumer gates. No
consumer ref was updated; Plaitformer's adoption candidate remains unmerged.
The historical private-registry HTTP 403 was not tested or resolved.
Changing Wikai's stylesheet requires a separate consumer task.

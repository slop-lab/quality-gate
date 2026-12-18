# Directory Markdown policy and navigation

[`docs/directory-md-policy`](qg.config.yaml) validates existing inventories by
default. Set `requireRoot: true` if uncovered paths need a root inventory.

## Document format

Start with one `#` title and `## Overview` with useful prose. See the
[sample DIRECTORY.md](DIRECTORY.md). `Purpose`, `Rationale`, and
`Responsibilities` may appear under `Overview` in that order; they are
required only in `mode: detailed`. The overview may end with
`### Integration Review` and `### Implementation` in either order. Use
`## Directories` for directory entries, `## Files` for files, and `## Details`
for optional notes, in that order. Omit sections with nothing to list.
Unknown, duplicate and out-of-order headings are errors.

Inventory rows have the form `` - `relative/path`: description ``. Each file
belongs to its closest ancestor with a `DIRECTORY.md`. Files without such an
ancestor are unchecked unless a root inventory is required. A document, tracked
or not, describes itself implicitly. A directory entry can point to a child
with its own inventory but cannot cover files owned by that child.

Paths are relative to the document. A trailing slash matches a directory and
covers files under it that belong to the same inventory. `*` and `?` match
within one path component; `**/` can match any number of directory levels,
including zero. For example, a `packages/DIRECTORY.md` can use:

```markdown
## Directories

- `*/src/`: Package implementation.

## Files

- `*/index.ts`: Package entry points outside `src/`.
```

### Listing exclusions

Inventories are for navigation, not exhaustive listings. By default, common
manifests, lockfiles, `README.md`, `LICENSE`, `.gitignore`, `.gitattributes`,
`tsconfig.json`, `tsconfig.*.json`, test directories (`test/`, `tests/`,
`__tests__/`), and `*.test.*` and `*.spec.*` files are skipped at any depth.
A pattern that matches only excluded paths is an error. A broader pattern
that also matches a listable path stays valid and skips the excluded matches.

Use `excludedPaths` to add to built-in and plugin exclusions, and
`includedPaths` to make matching paths listable again. Both take globs relative
to the config file that declares the option. Inherited options keep that base
even when a nested config changes another option. An override's `directory`
limits where it applies; it does not change the base of either option. A
trailing slash selects a directory and its descendants.

Settings are resolved as for `DIRECTORY.md` in the candidate's directory,
even if the inventory lives in an ancestor. For example, in `pkg/.qg.yaml`:

```yaml
rules:
  docs/directory-md-policy:
    options:
      excludedPaths: ["pkg/"]
```

This excludes `pkg/pkg/` and its descendants, not the parent inventory's
`pkg/` entry. Options in the root config, including root overrides, still use
QG-root-relative globs:

```yaml
overrides:
  - directory: packages/cli
    rules:
      docs/directory-md-policy:
        options:
          excludedPaths: ["packages/cli/**/*.generated.ts"]
          includedPaths: ["packages/cli/package.json"]
```

`ignoredPaths` is distinct: it uses QG-root-relative globs and makes matching
paths optional, including paths that would otherwise be excluded. Set it on the
inventory's rule options to allow a path both to be omitted and to satisfy a
listing without error.
Plugins can add to the defaults by exporting QG-root-relative
`directoryMdExcludedPaths` from a module loaded via `ruleModules`.

Changing, adding, or deleting a nested config in a changed scan also rechecks
affected parent and descendant inventories.

Staged checks use index paths and index documents, including staged deletions
and rename origins. Full checks use the working tree: tracked paths still
present and non-ignored untracked paths. New files covered by a directory entry
need no annotation. Files covered only by a file entry still need a reasoned
same-line suppression until staged. An unlisted file is still an error. Set
`trackedOnly: true` in the root rule options to exclude untracked paths from
worktree inventories. For a file entry with a reason:

```markdown
- `notes.txt`: Local notes. <!-- qg-suppress-line docs/directory-md-policy: Local draft. -->
```

## Run the example

From the checkout root, run `just build` and then:

```sh
node packages/cli/dist/index.mjs check --root examples/directory-md --full --rules-only
node examples/directory-md/show.mjs --ancestors examples/directory-md
node examples/directory-md/show.mjs --role integration-review examples/directory-md
node examples/directory-md/show.mjs --role implementation --details examples/directory-md
```

The script treats the current working directory as the traversal root. By
default it prints the target's common overview and `Directories` section.
`--ancestors` includes available documents from root to target, skipping
directories without one. `--role` adds only that role's overview. `--details`
also adds `Files` and `Details`. QG suppression comments are never
printed. This is a read-only example, not a new `qg` subcommand.

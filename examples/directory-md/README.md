# Directory Markdown policy and navigation

`docs/directory-md-policy` validates existing inventories by default. This
example's [configuration](qg.config.yaml) declares routine paths that don't need
descriptions. Set `requireRoot: true` if uncovered files must have a root inventory.

## Document format

Start with one `#` title, `## Overview` with useful prose, and `## Files`.
See the [sample DIRECTORY.md](DIRECTORY.md) for optional subsections. `Purpose`,
`Rationale`, and `Responsibilities` may appear under `Overview` in that order;
they are required only in `mode: detailed`. The overview may end with
`### Integration Review` and `### Implementation` in either order. `## Details`
may follow `Files`. Unknown, duplicate and out-of-order headings are errors.

Inventory rows have the form `` - `relative/path`: description ``. Each file
belongs to its closest ancestor with a `DIRECTORY.md`. Files without such an
ancestor are unchecked unless a root inventory is required. A document, tracked
or not, describes itself implicitly. A directory entry can point to a child with its own inventory,
but cannot cover files owned by that child. Empty `Files` sections are allowed
when there are no other paths to list.

Paths are relative to the document. A trailing slash matches a directory and
covers files under it that belong to the same inventory. `*` and `?` match
within one path component; `**/` can match any number of directory levels,
including zero. For example, a `packages/DIRECTORY.md` can use:

```markdown
- `*/package.json`: Package manifests.
- `**/tests/`: Package tests.
```

This avoids repeating the same entries in individual packages. Every entry
must match at least one path in the inventory. Use `ignoredPaths` to exempt
routine files such as `**/package.json` or directory trees such as `**/tests/`.
These globs are relative to the QG root, not to each document.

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
default it prints just the target's common overview. `--ancestors` includes
available documents from root to target, skipping directories without one.
`--role` adds only that role's overview. `--details` adds the inventory and
optional details to the selected overview. QG suppression comments are never
printed. This is a read-only example, not a new `qg` subcommand.

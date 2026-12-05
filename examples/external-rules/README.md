# External rule pack example

[`rules.mjs`](rules.mjs) uses `createFilePathRule` from `@slop-lab/qg-core` to
check Markdown filenames under `notes/`. The helper owns file selection and
changed/full scan behavior. The rule is opt-in; [`qg.config.yaml`](qg.config.yaml)
loads the module and enables `example/note-name`.

After `pnpm install --frozen-lockfile` and `just build`, run from the repository
root:

```sh
node packages/cli/dist/index.mjs rules --root examples/external-rules
node packages/cli/dist/index.mjs check --root examples/external-rules --full
```

The [sample note](notes/meeting-notes.md) passes; a file named `Meeting Notes.md`
in `notes/` fails. In a separate project, install `@slop-lab/qg` and
`@slop-lab/qg-core` as development dependencies, copy `rules.mjs`, and put the
settings in the project's root `.qg.yaml`.

To distribute the same module in an npm package, place `rules.mjs` next to a
manifest like this:

```json
{
  "name": "@example/qg-notes",
  "version": "1.0.0",
  "exports": "./rules.mjs",
  "files": ["rules.mjs"],
  "peerDependencies": {
    "@slop-lab/qg-core": "^0.1.2"
  }
}
```

Set the core peer range to the versions you test against. Install the package
in the consumer and replace `./rules.mjs` with its installed name:

```yaml
ruleModules: ["@example/qg-notes"]
rules:
  example/note-name: error
```

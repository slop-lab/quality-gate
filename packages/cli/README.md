# QG

`@slop-lab/qg` provides the `qg` CLI for repository quality checks.
Requires Node.js 24 or later.

The CLI uses core, `@slop-lab/qg-run-checks`, and recommended rules as runtime
dependencies. The default set contains Git and file checks. JavaScript and
TypeScript test rules are separate optional packages.

```sh
pnpm add -D @slop-lab/qg
```

Run QG from a Git project's root. The default rules require a root `README.md`
and this line in the root `.gitattributes`:

```text
* text=auto eol=lf
```

For a README with Korean text or emoji, allow the languages and the specific
characters in `.qg.yaml`. This example permits Korean and the rocket emoji.

```yaml
rules:
  markdown/allowed-characters:
    options:
      allowedLanguages: [ko]
      allowedCharacters: ["\U0001F680"]
```

```sh
pnpm exec qg check --full
```

By default, checks inspect staged paths and index contents. `--full` scans the
working tree. Configure rules with `.qg.yaml` or `.qg.yml` at the project root;
nested config files apply to their directory and descendants.

From a monorepo subdirectory, pass the project root explicitly. For example,
from `packages/web/` in a repository with QG installed at its root:

```sh
pnpm exec qg check --root ../.. --full
```

```yaml
rules:
  git/no-ignored-tracked-files: error
  git/no-tracked-local-files: error
  docs/valid-reference: error
  files/max-bytes:
    severity: error
    options: { limit: 1000000 }
```

For JS/TS projects, install `@slop-lab/qg-rules-js` and select `presets: [js]`.
It contains source directives, test fixture, package manifest and pnpm policies.
Use per-rule settings or focused `js-directives` / `js-test-fixtures` presets
from the same package. Installed packages are not activated automatically.

The CLI automatically warns on stderr if the local QG hook is missing or
outdated. Set `hooks.preCommit.installation` to `auto` to install or update QG hooks
automatically, or `off` to skip hook setup. The default is `check` (warn only). Rule diagnostics and exit status remain independent.

Install a Git pre-commit hook with the published package:

```sh
pnpm exec qg hooks install
pnpm exec qg run-hook pre-commit  # run the complete hook manually
```

The CLI and hook share top-level `checks` from the root configuration. The hook
selects staged rule inputs. Commands and tests use the working tree. Install the adapter for each
selected test type. This example uses `@slop-lab/qg-test-adapter-node-test`.

```yaml
checks:
  tests:
    type: node-test
    files: ["test/**/*.test.mjs"]
    message: "Fix tests before committing."
```

Load formatter/linter adapters through tool-specific modules such as
`ruleModules: ["@slop-lab/qg-rules-biome"]`, then enable `external/biome`.
This does not require a JS preset. See
[pre-commit setup](https://github.com/slop-lab/quality-gate/blob/main/docs/cli.md#run-hook-pre-commit-and-hooks-install).
Library users can run the same checks through `runChecks` from
`@slop-lab/qg-run-checks` without importing or running the CLI.

An optional project daemon supports persistent rule caches:

```sh
pnpm exec qg daemon start
# Run in another terminal:
pnpm exec qg daemon status
pnpm exec qg check
pnpm exec qg daemon stop
```

The daemon runs in the foreground and uses named pipes on Windows or Unix-domain
sockets on other platforms. Add `.local/` to the project's `.gitignore` for
runtime data under `.local/cache/qg/`.

Recommended checks include `markdown/allowed-characters` (ASCII and common typography by default),
Markdown table-style rules, and `qg/require-suppression-reason`. Add `allowedLanguages` or
`allowedCharacters` through rule options for multilingual documents. Inline
suppression comments require a reason and support word, line, next-line,
and paired start/end scopes.

See the [CLI reference](https://github.com/slop-lab/quality-gate/blob/main/docs/cli.md)
for all commands and configuration options.

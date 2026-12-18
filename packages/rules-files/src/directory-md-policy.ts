import { posix } from "node:path";
import {
  alternateRootConfigNames,
  type Diagnostic,
  globToRegExp,
  localConfigNames,
  type Rule,
  type RuleContext,
} from "@slop-lab/qg-core";
import {
  type DirectoryMdEntry,
  directoryMdFilename,
  directoryMdRuleId,
  parseDirectoryMd,
} from "./directory-md.js";

export interface DirectoryMdOptions {
  mode?: "concise" | "detailed";
  /** Also require a root inventory for files without a nearer document. */
  requireRoot?: boolean;
  /** Optional listings, even for excluded paths. Globs are repository-relative. */
  ignoredPaths?: string[];
  /** Additional exclusions, relative to the config that declares this option. */
  excludedPaths?: string[];
  /** Exceptions to exclusions, relative to the config that declares this option. */
  includedPaths?: string[];
  /** Limit non-staged inventories to tracked paths across the repository. */
  trackedOnly?: boolean;
}

type Context = RuleContext<DirectoryMdOptions>;
interface Inventory {
  files: string[];
  directories: string[];
}

const defaultExcludedPaths = [
  "**/{pnpm-lock.yaml,package-lock.json,yarn.lock,pnpm-workspace.yaml}",
  "**/{.gitignore,.gitattributes,LICENSE,README.md,package.json,tsconfig.json}",
  "**/tsconfig.*.json",
  "**/{test,tests,__tests__}/",
  "**/*.{test,spec}.*",
];

const policy = {
  metadata: {
    id: directoryMdRuleId,
    name: "Directory Markdown policy",
    description:
      "Validates DIRECTORY.md sections and their inventories of Git-visible paths.",
    defaultSeverity: "error",
    supports: ["changed", "full"],
    scope: "file",
    requires: ["fileContent", "process"],
    fixable: "none",
    defaultOptions: {
      ignoredPaths: [],
      mode: "concise",
      requireRoot: false,
      trackedOnly: false,
    } satisfies DirectoryMdOptions,
  } satisfies Rule<DirectoryMdOptions>["metadata"],
  async check(context: Context, baseExclusions: readonly RegExp[]) {
    if (context.mode === "changed" && !context.changes.length) return [];
    const rootConfig = context.resolveConfig(directoryMdFilename);
    if (
      rootConfig.options.requireRoot !== undefined &&
      typeof rootConfig.options.requireRoot !== "boolean"
    )
      throw new Error(`${directoryMdRuleId}: requireRoot must be a boolean.`);
    if (
      rootConfig.options.trackedOnly !== undefined &&
      typeof rootConfig.options.trackedOnly !== "boolean"
    )
      throw new Error(`${directoryMdRuleId}: trackedOnly must be a boolean.`);
    const index = await gitPaths(
      context,
      ["--cached", "--deduplicate"],
      !rootConfig.options.requireRoot,
    );
    if (!index) return [];
    const tracked = new Set(index);
    const untracked =
      context.staged || rootConfig.options.trackedOnly
        ? []
        : ((await gitPaths(context, ["--others", "--exclude-standard"])) ?? []);
    if (!context.staged) {
      for (const deleted of (await gitPaths(context, ["--deleted"])) ?? [])
        tracked.delete(deleted);
    }
    const paths = [...tracked, ...untracked].sort();
    const documents = new Set(
      paths
        .filter((path) => posix.basename(path) === directoryMdFilename)
        .map((path) => posix.dirname(path)),
    );
    if (!documents.size && !rootConfig.options.requireRoot) return [];
    const owners = new Map<string, string>();
    function owner(directory: string): string {
      if (directory === "." || documents.has(directory)) return directory;
      const known = owners.get(directory);
      if (known !== undefined) return known;
      const result = owner(posix.dirname(directory));
      owners.set(directory, result);
      return result;
    }
    const filters = new Map<string, (path: string) => boolean>();
    function isExcluded(path: string, directory: string): boolean {
      let filter = filters.get(directory);
      if (!filter) {
        const { options, optionDirectories } = context.resolveConfig(
          posix.join(directory, directoryMdFilename),
        );
        const excluded = pathMatcher(
          options.excludedPaths,
          optionDirectories?.get("excludedPaths"),
        );
        const included = pathMatcher(
          options.includedPaths,
          optionDirectories?.get("includedPaths"),
        );
        filter = (candidate) =>
          (baseExclusions.some((glob) => glob.test(candidate)) ||
            excluded?.(candidate) === true) &&
          !included?.(candidate);
        filters.set(directory, filter);
      }
      return filter(path);
    }
    const selected = new Set<string>();
    if (context.mode === "changed") {
      const configDirectories = new Set<string>();
      for (const change of context.changes) {
        for (const path of [
          change.path,
          change.status === "renamed" ? change.oldPath : undefined,
        ]) {
          if (!path) continue;
          const directory = posix.dirname(path);
          selected.add(owner(directory));
          const name = posix.basename(path);
          const isConfig =
            localConfigNames.includes(name) ||
            (directory === "." && alternateRootConfigNames.includes(name));
          if (isConfig) configDirectories.add(directory);
          if (isConfig || name === directoryMdFilename) {
            selected.add(owner(posix.dirname(directory)));
          }
        }
      }
      if (configDirectories.size) {
        // A changed config can affect descendant inventories as well as the
        // parent inventory's entry for the config directory itself.
        for (const directory of documents) {
          if (configDirectories.has(".")) {
            selected.add(directory);
            continue;
          }
          for (const ancestor of ancestors(directory)) {
            if (configDirectories.has(ancestor)) {
              selected.add(directory);
              break;
            }
          }
        }
      }
    }

    const inventories = new Map<string, Inventory>();
    function inventory(directory: string): Inventory | undefined {
      if (context.mode === "changed" && !selected.has(directory))
        return undefined;
      let result = inventories.get(directory);
      if (!result) {
        result = { files: [], directories: [] };
        inventories.set(directory, result);
      }
      return result;
    }
    const seenDirectories = new Set<string>();
    for (const path of paths) {
      const parent = posix.dirname(path);
      inventory(owner(parent))?.files.push(path);
      for (const directory of ancestors(parent)) {
        if (seenDirectories.has(directory)) break;
        seenDirectories.add(directory);
        // A directory entry may point to a child with its own inventory.
        inventory(owner(posix.dirname(directory)))?.directories.push(directory);
      }
    }
    const diagnostics: Diagnostic[] = [];
    for (const [directory, contents] of inventories) {
      const path = posix.join(directory, directoryMdFilename);
      const config = context.resolveConfig(path);
      if (!config.enabled) continue;
      const ignored = pathGlobs(config.options.ignoredPaths);
      const isIgnored = (candidate: string) =>
        ignored.some((glob) => glob.test(candidate));
      const report = (message: string, line?: number) => {
        diagnostics.push({
          ruleId: directoryMdRuleId,
          scope: "file",
          severity: config.severity,
          path,
          line,
          message,
          suppressible: false,
        });
      };
      if (!documents.has(directory)) {
        if (
          config.options.requireRoot &&
          contents.files.some(
            (file) =>
              !isIgnored(file) && !isExcluded(file, posix.dirname(file)),
          )
        ) {
          report(
            `Add ${path} to describe files without a nearer directory document.`,
          );
        }
        continue;
      }
      const document = parseDirectoryMd(
        await context.fs.readFile(path),
        config.options.mode,
      );
      for (const issue of document.issues) report(issue.message, issue.line);
      if (document.issues.length) continue;

      const fileEntries = new EntryIndex(false);
      const directoryEntries = new EntryIndex(true);
      for (const entry of document.entries) {
        (entry.pattern.endsWith("/") ? directoryEntries : fileEntries).add(
          entry,
        );
      }
      const matched = new Set<DirectoryMdEntry>();
      const excludedMatches = new Map<DirectoryMdEntry, string>();
      function recordMatches(
        entries: readonly DirectoryMdEntry[],
        candidate: string,
        excluded: boolean,
      ) {
        for (const entry of entries) {
          if (!excluded) matched.add(entry);
          else if (!excludedMatches.has(entry))
            excludedMatches.set(entry, candidate);
        }
      }
      const directoryMatches = new Set<string>();
      for (const child of contents.directories) {
        const matches = directoryEntries.match(relativeTo(directory, child));
        if (!matches.length) continue;
        const candidate = `${child}/`;
        const excluded = !isIgnored(candidate) && isExcluded(candidate, child);
        recordMatches(matches, candidate, excluded);
        if (!excluded) directoryMatches.add(child);
      }
      for (const file of contents.files) {
        const matches = fileEntries.match(relativeTo(directory, file));
        const ignored = file === path || isIgnored(file);
        const parent = posix.dirname(file);
        const excluded = !ignored && isExcluded(file, parent);
        recordMatches(matches, file, excluded);
        if (ignored || excluded) continue;
        let coveredByDirectory = false;
        for (const child of ancestors(parent, directory)) {
          if (!directoryMatches.has(child)) continue;
          coveredByDirectory = true;
          break;
        }
        const first = matches[0];
        if (!first && !coveredByDirectory) {
          report(`List ${file} in ${path}.`);
        } else if (
          first &&
          !tracked.has(file) &&
          !coveredByDirectory &&
          !matches.some((entry) => entry.allowsUntracked)
        ) {
          report(
            `Untracked path ${file} requires a ${directoryMdRuleId} line suppression with a reason on a matching inventory bullet.`,
            first.line,
          );
        }
      }
      for (const entry of document.entries) {
        if (matched.has(entry)) continue;
        const excluded = excludedMatches.get(entry);
        report(
          excluded === undefined
            ? `Inventory pattern matches no path: ${entry.pattern}.`
            : `Inventory pattern matches only excluded paths: ${entry.pattern} (for example ${excluded}).`,
          entry.line,
        );
      }
    }
    return diagnostics;
  },
};

/** Create the inventory rule with exclusions supplied by rule modules. */
export function createDirectoryMdPolicyRule(
  pluginExcludedPaths: readonly string[] = [],
): Rule<DirectoryMdOptions> {
  const exclusions = pathGlobs([
    ...defaultExcludedPaths,
    ...pluginExcludedPaths,
  ]);
  return {
    metadata: policy.metadata,
    check: (context) => policy.check(context, exclusions),
  };
}

export const directoryMdPolicyRule = createDirectoryMdPolicyRule();

function pathGlobs(patterns: readonly string[] = []): RegExp[] {
  return patterns.map((pattern) =>
    globToRegExp(pattern.endsWith("/") ? `${pattern}**` : pattern),
  );
}

function pathMatcher(patterns?: readonly string[], directory?: string) {
  if (!patterns?.length) return undefined;
  const globs = pathGlobs(patterns);
  if (directory === undefined)
    return (path: string) => globs.some((glob) => glob.test(path));
  const prefix = `${directory}/`;
  return (path: string) => {
    if (!path.startsWith(prefix) || path.length === prefix.length) return false;
    const relative = path.slice(prefix.length);
    return globs.some((glob) => glob.test(relative));
  };
}

class EntryIndex {
  private readonly literals = new Map<string, DirectoryMdEntry>();
  private readonly globs: { pattern: RegExp; entry: DirectoryMdEntry }[] = [];

  constructor(private readonly directory: boolean) {}

  add(entry: DirectoryMdEntry) {
    const pattern = this.directory ? entry.pattern.slice(0, -1) : entry.pattern;
    if (/[*?]/.test(pattern))
      this.globs.push({ pattern: globToRegExp(pattern), entry });
    else this.literals.set(pattern, entry);
  }

  match(path: string): DirectoryMdEntry[] {
    const results: DirectoryMdEntry[] = [];
    const literal = this.literals.get(path);
    if (literal) results.push(literal);
    for (const { pattern, entry } of this.globs) {
      if (pattern.test(path)) results.push(entry);
    }
    return results;
  }
}

function* ancestors(start: string, stop = ".") {
  for (
    let directory = start;
    directory !== stop && directory !== ".";
    directory = posix.dirname(directory)
  ) {
    yield directory;
  }
}

function relativeTo(directory: string, path: string): string {
  return directory === "." ? path : path.slice(directory.length + 1);
}

async function gitPaths(
  context: Context,
  args: string[],
  allowOutsideGit = false,
) {
  const result = await context.process.exec({
    command: "git",
    args: ["ls-files", "-z", ...args],
    cwd: context.root,
    env: { LC_ALL: "C" },
  });
  if (
    allowOutsideGit &&
    result.exitCode === 128 &&
    result.stderr.startsWith("fatal: not a git repository")
  )
    return undefined;
  if (result.exitCode !== 0)
    throw new Error(`git ls-files failed: ${result.stderr.trim()}`);
  return result.stdout.split("\0").filter(Boolean);
}

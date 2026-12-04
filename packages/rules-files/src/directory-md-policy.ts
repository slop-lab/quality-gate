import { posix } from "node:path";
import {
  type Diagnostic,
  globToRegExp,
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
  /** Repository-relative file globs or directory globs with a trailing slash. */
  ignoredPaths?: string[];
  /** Limit non-staged inventories to tracked paths across the repository. */
  trackedOnly?: boolean;
}

type Context = RuleContext<DirectoryMdOptions>;
interface Inventory {
  files: string[];
  directories: string[];
}

export const directoryMdPolicyRule: Rule<DirectoryMdOptions> = {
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
    },
  },
  async check(context) {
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
    const selected = new Set<string>();
    if (context.mode === "changed") {
      for (const change of context.changes) {
        for (const path of [
          change.path,
          change.status === "renamed" ? change.oldPath : undefined,
        ]) {
          if (!path) continue;
          const directory = posix.dirname(path);
          selected.add(owner(directory));
          if (posix.basename(path) === directoryMdFilename) {
            selected.add(owner(posix.dirname(directory)));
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
      const ignored = (config.options.ignoredPaths ?? []).map((pattern) =>
        globToRegExp(pattern.endsWith("/") ? `${pattern}**` : pattern),
      );
      const isIgnored = (file: string) =>
        ignored.some((glob) => glob.test(file));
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
          contents.files.some((file) => !isIgnored(file))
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
      const directoryMatches = new Set<string>();
      for (const child of contents.directories) {
        const matches = directoryEntries.match(
          relativeTo(directory, child),
          matched,
        );
        if (matches.length) directoryMatches.add(child);
      }
      for (const file of contents.files) {
        const matches = fileEntries.match(relativeTo(directory, file), matched);
        if (file === path || isIgnored(file)) continue;
        let coveredByDirectory = false;
        for (const child of ancestors(posix.dirname(file), directory)) {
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
        if (!matched.has(entry))
          report(
            `Inventory pattern matches no path: ${entry.pattern}.`,
            entry.line,
          );
      }
    }
    return diagnostics;
  },
};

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

  match(path: string, matched: Set<DirectoryMdEntry>): DirectoryMdEntry[] {
    const results: DirectoryMdEntry[] = [];
    const literal = this.literals.get(path);
    if (literal) results.push(literal);
    for (const { pattern, entry } of this.globs) {
      if (pattern.test(path)) results.push(entry);
    }
    for (const result of results) matched.add(result);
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

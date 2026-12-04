import { basename, dirname, join } from "node:path/posix";
import type { Diagnostic, Rule, RuleContext } from "@slop-lab/qg-core";

const ignoredDirectories = new Set([
  ".git",
  ".local",
  ".qg",
  "node_modules",
  "dist",
]);

export const noNestedGitignorePatternsRule: Rule = {
  metadata: {
    id: "git/no-nested-gitignore-patterns",
    name: "No nested gitignore patterns",
    description:
      "Keeps path-specific ignore patterns near the directories they describe.",
    defaultSeverity: "error",
    defaultEnabled: false,
    supports: ["changed", "full"],
    scope: "file",
    requires: ["fileContent", "directoryListings"],
    fixable: "suggestion",
  },
  async check(context) {
    const diagnostics: Diagnostic[] = [];
    for (const path of await gitignorePaths(context)) {
      const resolved = context.resolveConfig(path);
      if (!resolved.enabled || !(await context.fs.isFile(path))) continue;
      const lines = (await context.fs.readFile(path))
        .replace(/^\uFEFF/, "")
        .split(/\r?\n/);
      for (const [index, line] of lines.entries()) {
        const placement = nestedPlacement(line);
        if (!placement) continue;
        const destination = join(
          dirname(path),
          placement.directory,
          ".gitignore",
        );
        diagnostics.push({
          ruleId: noNestedGitignorePatternsRule.metadata.id,
          severity: resolved.severity,
          scope: "file",
          path,
          line: index + 1,
          column: 1,
          message: `Keep this nested pattern in ${destination}.`,
          suggestedFix: {
            message: `Move the pattern to ${destination} as ${JSON.stringify(placement.pattern)}, preserving the order of related patterns.`,
          },
        });
      }
    }
    return diagnostics;
  },
};

async function gitignorePaths(context: RuleContext): Promise<string[]> {
  const paths = new Set<string>();
  if (context.mode === "changed") {
    for (const { path, status } of context.changes) {
      if (
        status !== "deleted" &&
        basename(path) === ".gitignore" &&
        !path.split("/").some((segment) => ignoredDirectories.has(segment))
      ) {
        paths.add(path);
      }
    }
  } else {
    const pending = ["."];
    for (
      let directory = pending.pop();
      directory !== undefined;
      directory = pending.pop()
    ) {
      for (const entry of await context.fs.readDirectory(directory)) {
        if (entry.type === "directory" && !ignoredDirectories.has(entry.name)) {
          pending.push(entry.path);
        } else if (entry.type === "file" && entry.name === ".gitignore") {
          paths.add(entry.path);
        }
      }
    }
  }
  return [...paths].sort();
}

function nestedPlacement(
  line: string,
): { directory: string; pattern: string } | undefined {
  if (line.startsWith("#")) return;
  const negation = line.startsWith("!") ? "!" : "";
  const start = negation.length + (line[negation.length] === "/" ? 1 : 0);
  const pattern = line.slice(start).replace(/ +$/, "");
  const body = pattern.endsWith("/") ? pattern.slice(0, -1) : pattern;
  // A fixed prefix stops at the first wildcard directory; keep one local directory.
  const literalDirectory = /((?:\\[^/]|[^/\\*?[])+)\\?\//y;
  let offset = 0;
  let end = 0;
  for (
    let match = literalDirectory.exec(body);
    match;
    match = literalDirectory.exec(body)
  ) {
    const directory = (match[1] ?? "").replace(/\\(.)/g, "$1");
    if (directory === "." || directory === "..") return;
    offset = end;
    end = literalDirectory.lastIndex;
  }
  if (offset === 0) return;
  return {
    directory: body.slice(0, offset).replace(/\\(.)/g, "$1").slice(0, -1),
    pattern: `${negation}/${line.slice(start + offset)}`,
  };
}

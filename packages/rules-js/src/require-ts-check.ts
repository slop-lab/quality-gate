import { posix } from "node:path";
import {
  type Diagnostic,
  type GeneratedArtifactRuleOptions,
  GitBaseline,
  type GitBaselineOptions,
  matchesAnyGlob,
  type Rule,
  type RuleContext,
} from "@slop-lab/qg-core";
import {
  checkedJavaScriptPaths,
  projectConfigName,
} from "./check-js-projects.js";

export interface RequireTsCheckOptions
  extends GeneratedArtifactRuleOptions,
    GitBaselineOptions {
  extensions?: string[];
  ignoredPaths?: string[];
  ignoredDirectories?: string[];
}

const defaults: Required<RequireTsCheckOptions> = {
  baselineCommit: false,
  extensions: [".js", ".jsx", ".mjs", ".cjs"],
  includeGenerated: false,
  ignoredPaths: [],
  ignoredDirectories: [".git", ".local", ".qg", "node_modules", "dist"],
};

export const requireTsCheckRule: Rule<RequireTsCheckOptions> = {
  metadata: {
    id: "js/require-ts-check",
    name: "Require JavaScript type checking",
    description:
      "Requires JavaScript type checking through a project config or an effective leading // @ts-check directive.",
    defaultSeverity: "error",
    supports: ["changed", "full"],
    scope: "file",
    requires: ["fileContent", "directoryListings", "process"],
    fixable: "suggestion",
    defaultOptions: defaults,
    ignoreGeneratedArtifacts: true,
  },
  async check(context) {
    const baseline = new GitBaseline(context);
    const candidates = new Map<string, string>();
    const inspections: { path: string; disabled: boolean }[] = [];
    for (const path of await candidatePaths(context)) {
      const resolved = context.resolveConfig(path);
      const options = { ...defaults, ...resolved.options };
      if (
        !resolved.enabled ||
        !isJavaScript(path, options) ||
        !(await context.fs.isFile(path))
      )
        continue;
      const content = await context.fs.readFile(path);
      const directive = tsCheckDirective(content);
      if (directive === "check") continue;
      inspections.push({ path, disabled: directive === "nocheck" });
      if (directive === undefined) candidates.set(path, content);
    }
    const checked = candidates.size
      ? await checkedJavaScriptPaths(
          context.fs,
          defaults.ignoredDirectories,
          candidates,
        )
      : new Set<string>();
    const diagnostics: Diagnostic[] = [];
    for (const { path, disabled } of inspections) {
      const resolved = context.resolveConfig(path);
      if (!disabled) {
        if (checked.has(path)) continue;
        const previous = await baseline.read(
          resolved.options.baselineCommit,
          path,
        );
        if (previous !== undefined && tsCheckDirective(previous) !== "check")
          continue;
      }
      diagnostics.push({
        ruleId: requireTsCheckRule.metadata.id,
        severity: resolved.severity,
        message:
          "JavaScript files must be covered by checkJs or have a leading // @ts-check directive; an effective @ts-nocheck is not allowed.",
        path,
        line: 1,
        column: 1,
        scope: "file",
        suggestedFix: {
          message:
            "Include the file in a checkJs project or add // @ts-check before code (after any shebang). Remove any overriding @ts-nocheck.",
        },
      });
    }
    return diagnostics;
  },
};

async function candidatePaths(
  context: RuleContext<RequireTsCheckOptions>,
): Promise<string[]> {
  if (
    context.mode === "changed" &&
    !context.changes.some(({ path, oldPath }) =>
      [path, oldPath].some(
        (name) => name && projectConfigName.test(posix.basename(name)),
      ),
    )
  ) {
    return [
      ...new Set(
        context.changes
          .filter((change) => change.status !== "deleted")
          .map((change) => change.path),
      ),
    ].sort();
  }
  const options = { ...defaults, ...context.options };
  const paths: string[] = [];
  const pending = ["."];
  while (pending.length > 0) {
    const directory = pending.shift();
    if (!directory) continue;
    for (const entry of await context.fs.readDirectory(directory)) {
      if (
        entry.type === "directory" &&
        !options.ignoredDirectories.includes(entry.name)
      )
        pending.push(entry.path);
      else if (entry.type === "file") paths.push(entry.path);
    }
  }
  return paths.sort();
}

function isJavaScript(
  path: string,
  options: Required<RequireTsCheckOptions>,
): boolean {
  return (
    options.extensions.some((extension) =>
      path.toLowerCase().endsWith(extension.toLowerCase()),
    ) &&
    !path
      .split("/")
      .some((part) => options.ignoredDirectories.includes(part)) &&
    !matchesAnyGlob(path, options.ignoredPaths)
  );
}

/** Scan leading trivia only; never mistake a string or a body comment for a pragma. */
function tsCheckDirective(content: string): "check" | "nocheck" | undefined {
  let offset = 0;
  let effective: "check" | "nocheck" | undefined;
  if (content.startsWith("#!")) {
    while (
      offset < content.length &&
      !/[\r\n\u2028\u2029]/.test(content[offset] ?? "")
    )
      offset += 1;
  }
  while (offset < content.length) {
    if (/\s/u.test(content[offset] ?? "")) {
      offset += 1;
      continue;
    }
    if (content.startsWith("//", offset)) {
      const start = offset;
      while (
        offset < content.length &&
        !/[\r\n\u2028\u2029]/.test(content[offset] ?? "")
      )
        offset += 1;
      const directive = /^\/\/\/?\s*@(ts-check|ts-nocheck)(?=\s|:|$)/i.exec(
        content.slice(start, offset),
      );
      if (directive)
        effective =
          directive[1]?.toLowerCase() === "ts-check" ? "check" : "nocheck";
    } else if (content.startsWith("/*", offset)) {
      const end = content.indexOf("*/", offset + 2);
      if (end < 0) break;
      offset = end + 2;
    } else break;
  }
  return effective;
}

import {
  type Diagnostic,
  type DiagnosticSeverity,
  type GeneratedArtifactRuleOptions,
  GitBaseline,
  type GitBaselineOptions,
  matchesAnyGlob,
  type Rule,
  type RuleContext,
  type RuleMetadata,
} from "@slop-lab/qg-core";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { gfmTable } from "micromark-extension-gfm-table";

export interface FileLimitOptions
  extends GeneratedArtifactRuleOptions,
    GitBaselineOptions {
  limit: number;
  /** max-lines only: warn above this count before reaching the error limit. */
  warningLimit?: number;
  /** max-line-length only: allow GFM tables and long HTTP(S) destinations in Markdown. */
  markdownExceptions?: boolean;
  ignoredPaths?: string[];
  ignoredDirectories?: string[];
}

const ignoredPaths: string[] = [];
const ignoredDirectories = [".git", ".local", ".qg", "node_modules", "dist"];

export const maxBytesRule: Rule<FileLimitOptions> = {
  metadata: metadata(
    "files/max-bytes",
    "Maximum file size",
    "Reports files larger than the configured byte limit.",
    1_000_000,
  ),
  async check(context) {
    return checkFiles(
      context,
      maxBytesRule.metadata.id,
      async (path, bytes, options) => {
        if (bytes.byteLength <= options.limit) return [];
        return [
          diagnostic(
            context,
            path,
            `File is ${bytes.byteLength} bytes; maximum is ${options.limit} bytes.`,
          ),
        ];
      },
    );
  },
};

export const maxLineLengthRule: Rule<FileLimitOptions> = {
  metadata: metadata(
    "files/max-line-length",
    "Maximum line length",
    "Reports text lines longer than the configured character limit.",
    500,
  ),
  async check(context) {
    const baseline = new GitBaseline(context);
    return checkFiles(
      context,
      maxLineLengthRule.metadata.id,
      async (path, bytes, options) => {
        if (isBinary(bytes)) return [];
        const lines = overlongLines(
          path,
          new TextDecoder().decode(bytes),
          options,
        );
        if (!lines.length) return [];
        const previous = await baseline.read(options.baselineCommit, path);
        const allowed = new Map<string, number>();
        if (previous !== undefined && !isBinaryText(previous)) {
          for (const { text } of overlongLines(path, previous, options))
            allowed.set(text, (allowed.get(text) ?? 0) + 1);
        }
        const diagnostics: Diagnostic[] = [];
        for (const { text, length, line } of lines) {
          const count = allowed.get(text) ?? 0;
          if (count > 0) {
            allowed.set(text, count - 1);
            continue;
          }
          diagnostics.push({
            ...diagnostic(
              context,
              path,
              `Line has ${length} characters; maximum is ${options.limit}.`,
            ),
            line,
            column: options.limit + 1,
          });
        }
        return diagnostics;
      },
    );
  },
};

export const maxLinesRule: Rule<FileLimitOptions> = {
  metadata: metadata(
    "files/max-lines",
    "Maximum line count",
    "Warns above 500 lines and errors above 1000 lines by default.",
    1_000,
    500,
  ),
  async check(context) {
    const baseline = new GitBaseline(context);
    return checkFiles(
      context,
      maxLinesRule.metadata.id,
      async (path, bytes, options) => {
        if (isBinary(bytes)) return [];
        const count = lineCount(new TextDecoder().decode(bytes));
        const severity =
          count > options.limit
            ? "error"
            : count > options.warningLimit
              ? "warning"
              : undefined;
        if (!severity) return [];
        const previous = await baseline.read(options.baselineCommit, path);
        if (
          previous !== undefined &&
          !isBinaryText(previous) &&
          count <= lineCount(previous)
        )
          return [];
        const limit =
          severity === "error" ? options.limit : options.warningLimit;
        return [
          diagnostic(
            context,
            path,
            `File has ${count} lines; ${severity} threshold is ${limit}.`,
            severity,
          ),
        ];
      },
    );
  },
};

export const fileRules = [maxBytesRule, maxLineLengthRule, maxLinesRule];

function metadata(
  id: string,
  name: string,
  description: string,
  limit: number,
  warningLimit?: number,
): RuleMetadata<FileLimitOptions> {
  return {
    id,
    name,
    description,
    defaultSeverity: "error" as const,
    ignoreGeneratedArtifacts: true,
    preserveDiagnosticSeverity: warningLimit !== undefined,
    supports: ["changed", "full"],
    scope: "file" as const,
    requires:
      id === "files/max-bytes" ? ["fileContent"] : ["fileContent", "process"],
    fixable: "none" as const,
    defaultOptions: {
      limit,
      ignoredPaths,
      ignoredDirectories,
      ...(warningLimit !== undefined ? { warningLimit } : {}),
    },
  };
}

async function checkFiles(
  context: RuleContext<FileLimitOptions>,
  ruleId: string,
  check: (
    path: string,
    bytes: Uint8Array,
    options: Required<FileLimitOptions>,
  ) => Promise<Diagnostic[]>,
): Promise<Diagnostic[]> {
  const paths =
    context.mode === "changed"
      ? changedFiles(context)
      : await allFiles(context);
  const diagnostics: Diagnostic[] = [];
  for (const path of paths) {
    const resolved = context.resolveConfig(path);
    if (!resolved.enabled) continue;
    const options = normalizeOptions(resolved.options);
    if (matchesAnyGlob(path, options.ignoredPaths)) continue;
    if (
      path.split("/").some((part) => options.ignoredDirectories.includes(part))
    )
      continue;
    if (!(await context.fs.isFile(path))) continue;
    for (const item of await check(
      path,
      await context.fs.readFileBytes(path),
      options,
    ))
      diagnostics.push({ ...item, ruleId });
  }
  return diagnostics;
}

function changedFiles(context: RuleContext<FileLimitOptions>): string[] {
  return [
    ...new Set(
      context.changes
        .filter((change) => change.status !== "deleted")
        .map((change) => change.path),
    ),
  ].sort();
}

async function allFiles(
  context: RuleContext<FileLimitOptions>,
): Promise<string[]> {
  const files: string[] = [];
  const pending = ["."];
  while (pending.length > 0) {
    const directory = pending.shift();
    if (!directory) continue;
    const globalOptions = normalizeOptions(context.options);
    for (const entry of await context.fs.readDirectory(directory)) {
      if (entry.type === "directory") {
        if (
          !entry.path
            .split("/")
            .some((part) => globalOptions.ignoredDirectories.includes(part))
        )
          pending.push(entry.path);
      } else if (entry.type === "file") {
        files.push(entry.path);
      }
    }
  }
  return files.sort();
}

function normalizeOptions(
  options: FileLimitOptions,
): Required<FileLimitOptions> {
  for (const [name, value] of [
    ["limit", options.limit],
    ["warningLimit", options.warningLimit],
  ] as const)
    if (value !== undefined && (!Number.isSafeInteger(value) || value < 0))
      throw new Error(`File ${name} must be a non-negative integer.`);
  if (
    options.markdownExceptions !== undefined &&
    typeof options.markdownExceptions !== "boolean"
  )
    throw new Error("markdownExceptions must be a boolean.");
  return {
    limit: options.limit,
    warningLimit: options.warningLimit ?? options.limit,
    includeGenerated: options.includeGenerated ?? false,
    ignoredPaths: options.ignoredPaths ?? ignoredPaths,
    ignoredDirectories: options.ignoredDirectories ?? ignoredDirectories,
    markdownExceptions: options.markdownExceptions ?? true,
    baselineCommit: options.baselineCommit ?? false,
  };
}

function diagnostic(
  context: RuleContext<FileLimitOptions>,
  path: string,
  message: string,
  severity?: DiagnosticSeverity,
): Diagnostic {
  return {
    ruleId: "",
    severity: severity ?? context.severity,
    message,
    path,
    scope: "file",
  };
}

function isBinary(bytes: Uint8Array): boolean {
  return bytes.subarray(0, 8_000).includes(0);
}

function lineCount(text: string): number {
  if (!text) return 0;
  let count = text.endsWith("\n") ? 0 : 1;
  for (
    let index = text.indexOf("\n");
    index !== -1;
    index = text.indexOf("\n", index + 1)
  )
    count += 1;
  return count;
}

function isBinaryText(text: string): boolean {
  const nul = text.indexOf("\0");
  return (
    nul !== -1 && nul < 8_000 && Buffer.byteLength(text.slice(0, nul)) < 8_000
  );
}

function overlongLines(
  path: string,
  content: string,
  options: Required<FileLimitOptions>,
) {
  const markdown =
    options.markdownExceptions && /\.(?:md|mdx|markdown)$/i.test(path);
  const lines: { text: string; length: number; line: number }[] = [];
  for (const [index, text] of content.split(/\r?\n/).entries()) {
    if (text.length <= options.limit) continue;
    const length = codePointLength(text);
    if (length <= options.limit) continue;
    if (
      markdown &&
      /https?:\/\//i.test(text) &&
      codePointLength(
        text.replace(/(?<![\w/])https?:\/\/[^\s<>()[\]"'`|]+/gi, "x"),
      ) <= options.limit
    )
      continue;
    lines.push({ text, length, line: index + 1 });
  }
  if (!markdown || !lines.some(({ text }) => text.includes("|"))) return lines;
  const tree = fromMarkdown(content, {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  });
  const tableLines = new Set<number>();
  function visit(node: (typeof tree)["children"][number] | typeof tree) {
    if (node.type === "table" && node.position) {
      for (
        let line = node.position.start.line;
        line <= node.position.end.line;
        line += 1
      )
        tableLines.add(line);
    } else if (node.type === "root" || node.type === "blockquote") {
      for (const child of node.children) visit(child);
    } else if (node.type === "list") {
      for (const item of node.children)
        for (const child of item.children) visit(child);
    }
  }
  visit(tree);
  return lines.filter(({ line }) => !tableLines.has(line));
}

function codePointLength(text: string): number {
  let length = 0;
  for (const _ of text) length += 1;
  return length;
}

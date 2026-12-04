import { posix } from "node:path";
import type { Diagnostic, Rule, RuleContext } from "@slop-lab/qg-core";
import {
  type BlockRange,
  lineAt,
  lineStarts,
  ManagedMarkdownError,
  parseBlockRanges,
} from "./managed-markdown.js";
import { checkReviewInventory } from "./review-inventory.js";

export {
  type ManagedBlock,
  ManagedMarkdownError,
  type ManagedMarkdownIssue,
  parseManagedMarkdown,
} from "./managed-markdown.js";

export interface AkbSpecOptions {
  maxBlockLines?: number;
  maxBatchBlocks?: number;
  /** Repository-relative directories, each with its own review inventory. */
  specPaths?: string[];
}

export interface LocatedBlock extends BlockRange {
  readonly path: string;
}

export interface SourceReferenceIssue {
  path: string;
  line?: number;
  message: string;
}

/** Extension point for an externally defined source-to-spec reference format. */
export type CheckSourceReferences = (
  context: RuleContext<AkbSpecOptions>,
  blocks: ReadonlyMap<string, LocatedBlock>,
) => Promise<readonly SourceReferenceIssue[]>;

const ruleId = "akb/spec-documents";
const defaults = { maxBlockLines: 80, maxBatchBlocks: 20, specPaths: ["spec"] };

export function createAkbSpecRule(
  checkSourceReferences?: CheckSourceReferences,
): Rule<AkbSpecOptions> {
  return {
    metadata: {
      id: ruleId,
      name: "AKB specification documents",
      description:
        "Validates managed Markdown and its review inventory without checking approvals.",
      defaultEnabled: false,
      defaultSeverity: "error",
      defaultOptions: defaults,
      supports: ["changed", "full"],
      scope: "file",
      requires: ["fileContent"],
      fixable: "none",
    },
    async check(context) {
      // Evidence may live anywhere; even an unrelated path change can remove it.
      if (context.mode === "changed" && !context.changes.length) return [];
      const diagnostics: Diagnostic[] = [];
      function report(
        path: string,
        code: string,
        message: string,
        line?: number,
      ) {
        diagnostics.push({
          ruleId,
          scope: "file",
          severity: context.severity,
          path,
          line,
          message,
          metadata: { code },
        });
      }
      const roots = specRoots(context.options);
      const files = await specFiles(context, roots);
      const blocks = new Map<string, LocatedBlock>();
      const inventories = new Map<string, string>();
      const incomplete = new Set<string>();
      const decoder = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: true,
      });
      for (const [path, root] of files) {
        const isInventory = path === posix.join(root, "review-inventory.md");
        const raw = await context.fs.readFileBytes(path);
        let markdown: string;
        try {
          markdown = decoder.decode(raw);
        } catch (error) {
          if (!(error instanceof TypeError)) throw error;
          report(path, "invalid-source", "Expected valid UTF-8 Markdown.", 1);
          if (!isInventory) incomplete.add(root);
          continue;
        }
        const starts = lineStarts(markdown);
        let parsed: readonly BlockRange[];
        try {
          parsed = parseBlockRanges(markdown, path);
        } catch (error) {
          if (!(error instanceof ManagedMarkdownError)) throw error;
          report(path, error.code, error.detail, lineAt(starts, error.offset));
          if (!isInventory) incomplete.add(root);
          continue;
        }
        if (isInventory) {
          inventories.set(path, markdown);
          for (const block of parsed) {
            report(
              path,
              "inventory-block",
              "Review inventory must not declare managed blocks.",
              lineAt(starts, block.span.start),
            );
          }
          continue;
        }
        const maxLines = limit(
          context.resolveConfig(path).options,
          "maxBlockLines",
        );
        for (const block of parsed) {
          const line = lineAt(starts, block.span.start);
          const first = blocks.get(block.anchor);
          if (first) {
            report(
              path,
              "duplicate-anchor",
              `Duplicate anchor ${block.anchor}, first seen in ${first.path}.`,
              line,
            );
            incomplete.add(root);
            const firstRoot = files.get(first.path);
            if (firstRoot !== undefined) incomplete.add(firstRoot);
          } else {
            blocks.set(block.anchor, { ...block, path });
          }
          const bodyLines =
            lineAt(starts, block.span.contentEnd) -
            lineAt(starts, block.span.contentStart);
          if (bodyLines > maxLines) {
            report(
              path,
              "block-size",
              `Block ${block.anchor} has ${bodyLines} body lines; the limit is ${maxLines}.`,
              line,
            );
          }
        }
      }
      for (const root of roots) {
        const path = posix.join(root, "review-inventory.md");
        if (!files.has(path)) {
          report(
            path,
            "missing-inventory",
            `Add ${path} for the managed specification.`,
          );
          continue;
        }
        const inventory = inventories.get(path);
        if (inventory === undefined) continue;
        const localBlocks = new Map(
          [...blocks].filter(([, block]) => files.get(block.path) === root),
        );
        await checkReviewInventory(
          inventory,
          context.fs,
          localBlocks,
          root,
          limit(context.resolveConfig(path).options, "maxBatchBlocks"),
          !incomplete.has(root),
          ({ code, message, line }) => report(path, code, message, line),
        );
      }
      if (!incomplete.size && checkSourceReferences) {
        for (const issue of await checkSourceReferences(context, blocks)) {
          report(issue.path, "source-reference", issue.message, issue.line);
        }
      }
      return diagnostics;
    },
  };
}

function limit(
  options: AkbSpecOptions,
  key: "maxBlockLines" | "maxBatchBlocks",
): number {
  const value = options[key] ?? defaults[key];
  if (!Number.isSafeInteger(value) || value < 1)
    throw new Error(`${ruleId}: ${key} must be a positive integer.`);
  return value;
}

function specRoots(options: AkbSpecOptions): string[] {
  const paths = options.specPaths ?? defaults.specPaths;
  if (
    !Array.isArray(paths) ||
    paths.some(
      (path) =>
        typeof path !== "string" ||
        !path
          .replace(/\/$/, "")
          .split("/")
          .every(
            (part) =>
              part &&
              part !== "." &&
              part !== ".." &&
              !/[\\:\p{Cc}]/u.test(part),
          ),
    )
  )
    throw new Error(
      `${ruleId}: specPaths must be repository-relative directories.`,
    );
  const roots = [
    ...new Set(paths.map((path) => path.replace(/\/$/, ""))),
  ].sort();
  if (
    roots.some((root, index) =>
      roots.slice(0, index).some((parent) => root.startsWith(`${parent}/`)),
    )
  )
    throw new Error(`${ruleId}: specPaths must not overlap.`);
  return roots;
}

async function specFiles(
  { fs }: RuleContext<AkbSpecOptions>,
  roots: string[],
): Promise<Map<string, string>> {
  const files = new Map<string, string>();
  for (const root of roots) {
    let directory = ".";
    // Enroll real directories only, including every component of a nested root.
    for (const part of root.split("/")) {
      const entry = (await fs.readDirectory(directory)).find(
        ({ name, type }) => name === part && type === "directory",
      );
      if (!entry) break;
      directory = entry.path;
    }
    if (directory !== root) continue;
    const pending = [root];
    for (const directory of pending) {
      for (const entry of await fs.readDirectory(directory)) {
        if (entry.type === "directory") pending.push(entry.path);
        else if (
          entry.type === "file" &&
          entry.name.endsWith(".md") &&
          entry.name !== "DIRECTORY.md"
        )
          files.set(entry.path, root);
      }
    }
  }
  return new Map(
    [...files].sort(([left], [right]) =>
      left < right ? -1 : left > right ? 1 : 0,
    ),
  );
}

export const akbSpecRule = createAkbSpecRule();
export const rules = [akbSpecRule];

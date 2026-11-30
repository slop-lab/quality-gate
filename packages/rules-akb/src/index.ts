import type { Diagnostic, Rule, RuleContext } from "@slop-lab/qg-core";
import {
  type BlockRange,
  lineAt,
  lineStarts,
  ManagedMarkdownError,
  parseBlockRanges,
} from "./managed-markdown.js";
import {
  checkReviewInventory,
  inventoryPath,
  specDirectory,
} from "./review-inventory.js";

export {
  type ManagedBlock,
  ManagedMarkdownError,
  type ManagedMarkdownIssue,
  parseManagedMarkdown,
} from "./managed-markdown.js";

export interface AkbSpecOptions {
  maxBlockLines?: number;
  maxBatchBlocks?: number;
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
const defaults = { maxBlockLines: 80, maxBatchBlocks: 20 };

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
      const files = await specFiles(context);
      const blocks = new Map<string, LocatedBlock>();
      let complete = true;
      let inventory: string | undefined;
      const decoder = new TextDecoder("utf-8", {
        fatal: true,
        ignoreBOM: true,
      });
      for (const path of files) {
        const raw = await context.fs.readFileBytes(path);
        let markdown: string;
        try {
          markdown = decoder.decode(raw);
        } catch (error) {
          if (!(error instanceof TypeError)) throw error;
          report(path, "invalid-source", "Expected valid UTF-8 Markdown.", 1);
          if (path !== inventoryPath) complete = false;
          continue;
        }
        const starts = lineStarts(markdown);
        let parsed: readonly BlockRange[];
        try {
          parsed = parseBlockRanges(markdown, path);
        } catch (error) {
          if (!(error instanceof ManagedMarkdownError)) throw error;
          report(path, error.code, error.detail, lineAt(starts, error.offset));
          if (path !== inventoryPath) complete = false;
          continue;
        }
        if (path === inventoryPath) {
          inventory = markdown;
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
            complete = false;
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
      if (!files.includes(inventoryPath))
        report(
          inventoryPath,
          "missing-inventory",
          `Add ${inventoryPath} for the managed specification.`,
        );
      if (inventory !== undefined) {
        await checkReviewInventory(
          inventory,
          context.fs,
          blocks,
          limit(context.resolveConfig(inventoryPath).options, "maxBatchBlocks"),
          complete,
          ({ code, message, line }) =>
            report(inventoryPath, code, message, line),
        );
      }
      if (complete && checkSourceReferences) {
        for (const issue of await checkSourceReferences(context, blocks)) {
          report(issue.path, "source-reference", issue.message, issue.line);
        }
      }
      return diagnostics;
    },
  };
}

function limit(options: AkbSpecOptions, key: keyof AkbSpecOptions): number {
  const value = options[key] ?? defaults[key];
  if (!Number.isSafeInteger(value) || value < 1)
    throw new Error(`${ruleId}: ${key} must be a positive integer.`);
  return value;
}

async function specFiles({
  fs,
}: RuleContext<AkbSpecOptions>): Promise<string[]> {
  const files: string[] = [];
  // Do not follow worktree symlinks when enrolling Markdown documents.
  if (
    !(await fs.readDirectory(".")).some(
      ({ name, type }) => name === specDirectory && type === "directory",
    )
  )
    return files;
  const pending = [specDirectory];
  for (const directory of pending) {
    for (const entry of await fs.readDirectory(directory)) {
      if (entry.type === "directory") pending.push(entry.path);
      else if (entry.type === "file" && entry.name.endsWith(".md"))
        files.push(entry.path);
    }
  }
  return files.sort();
}

export const akbSpecRule = createAkbSpecRule();
export const rules = [akbSpecRule];

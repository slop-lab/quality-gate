import { posix } from "node:path";
import type { FileSystemProvider } from "@slop-lab/qg-core";
import type { Table, TableCell, TableRow } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { gfmTable } from "micromark-extension-gfm-table";
import { isManagedAnchor } from "./managed-markdown.js";

export const specDirectory = "spec";
export const inventoryPath = `${specDirectory}/review-inventory.md`;
const blockHeaders = [
  "Block ID",
  "Title",
  "Importance",
  "Area",
  "Evidence (file and test)",
  "Decision needed",
];
const batchHeaders = ["Batch", "Scope", "Blocks", "Owner discussion"];

export interface InventoryIssue {
  code:
    | "inventory-table"
    | "inventory-entry"
    | "importance"
    | "evidence"
    | "review-batch"
    | "batch-size";
  message: string;
  line?: number;
}

type Report = (issue: InventoryIssue) => void;

export async function checkReviewInventory(
  markdown: string,
  fs: FileSystemProvider,
  blocks: ReadonlyMap<string, { path: string }>,
  maxBatchBlocks: number,
  complete: boolean,
  report: Report,
): Promise<void> {
  const { children } = fromMarkdown(markdown, {
    extensions: [gfmTable()],
    mdastExtensions: [gfmTableFromMarkdown()],
  });
  const sections = new Map<
    string,
    { headings: number; tables: Table[]; line?: number }
  >();
  let section: string | undefined;
  for (const node of children) {
    if (node.type === "heading" && node.depth <= 2) {
      section =
        node.depth === 2 &&
        node.children.length === 1 &&
        node.children[0]?.type === "text"
          ? node.children[0].value
          : undefined;
      if (section) {
        const existing = sections.get(section);
        if (existing) existing.headings++;
        else
          sections.set(section, {
            headings: 1,
            tables: [],
            line: node.position?.start.line,
          });
      }
    } else if (node.type === "table" && section) {
      sections.get(section)?.tables.push(node);
    }
  }

  function rows(section: string, expected: string[]): TableRow[] | undefined {
    const found = sections.get(section);
    const table = found?.tables[0];
    const header = table?.children[0];
    if (
      found?.headings !== 1 ||
      found.tables.length !== 1 ||
      !table ||
      header?.children.length !== expected.length ||
      expected.some((label, column) => text(header.children[column]) !== label)
    ) {
      report({
        code: "inventory-table",
        line: found?.line,
        message: `Expected one ${section} table with columns: ${expected.join(", ")}.`,
      });
      return undefined;
    }
    return table.children.slice(1);
  }

  const entries = rows("Block inventory", blockHeaders);
  if (entries) {
    const listed = new Set<string>();
    const evidence = new Map<string, boolean>();
    for (const row of entries) {
      const line = row.position?.start.line;
      const [idCell, title, importance, , evidenceCell] = row.children;
      const token =
        idCell?.children.length === 1 ? idCell.children[0] : undefined;
      const id = token?.type === "inlineCode" ? token.value : "";
      if (row.children.length !== blockHeaders.length || !isManagedAnchor(id)) {
        report({
          code: "inventory-entry",
          line,
          message: "Expected six columns and a valid block ID in backticks.",
        });
        continue;
      }
      if (listed.has(id))
        report({
          code: "inventory-entry",
          line,
          message: `Block ${id} has more than one inventory row.`,
        });
      listed.add(id);
      const block = blocks.get(id);
      const titlePath = oneLink(title);
      if (complete && !block) {
        report({
          code: "inventory-entry",
          line,
          message: `Inventory row ${id} has no managed block.`,
        });
      } else if (
        titlePath === undefined ||
        (complete && block && titlePath !== block.path)
      ) {
        report({
          code: "inventory-entry",
          line,
          message: `Title for ${id} must link to ${block?.path ?? "its spec document"}.`,
        });
      }
      if (!/^P[0-3]$/u.test(text(importance) ?? "")) {
        report({
          code: "importance",
          line,
          message: `Importance for ${id} must be P0, P1, P2, or P3.`,
        });
      }
      const urls = evidenceLinks(evidenceCell);
      if (!urls) {
        report({
          code: "evidence",
          line,
          message: `Evidence for ${id} must be a comma-separated list of Markdown file links.`,
        });
      } else {
        for (const url of urls) {
          const path = localPath(url);
          if (path !== undefined && !evidence.has(path))
            evidence.set(path, await fs.isFile(path));
          if (!path || !evidence.get(path)) {
            report({
              code: "evidence",
              line,
              message: `Evidence for ${id} does not name an existing project file: ${url}.`,
            });
          }
        }
      }
    }
    for (const [id, block] of blocks) {
      if (!listed.has(id))
        report({
          code: "inventory-entry",
          message: `Add an inventory row for ${id} in ${block.path}.`,
        });
    }
  }

  const batches = rows("Proposed review batches", batchHeaders);
  if (!batches) return;
  const counts = new Map<string, number>();
  for (const block of blocks.values())
    counts.set(block.path, (counts.get(block.path) ?? 0) + 1);
  const covered = new Set<string>();
  for (const row of batches) {
    const line = row.position?.start.line;
    const [, scope, countCell] = row.children;
    const scopePath = oneLink(scope);
    const count = text(countCell) ?? "";
    if (
      row.children.length !== batchHeaders.length ||
      !scopePath?.startsWith(`${specDirectory}/`) ||
      !scopePath.endsWith(".md") ||
      scopePath === inventoryPath ||
      !/^[1-9][0-9]*$/u.test(count) ||
      !Number.isSafeInteger(Number(count))
    ) {
      report({
        code: "review-batch",
        line,
        message:
          "Expected four columns, a spec document link, and a positive block count.",
      });
      continue;
    }
    if (covered.has(scopePath)) {
      report({
        code: "review-batch",
        line,
        message: `Spec document ${scopePath} has more than one review batch.`,
      });
    }
    covered.add(scopePath);
    if (!complete) continue;
    const actual = counts.get(scopePath) ?? 0;
    if (actual !== Number(count)) {
      report({
        code: "review-batch",
        line,
        message: `Batch for ${scopePath} lists ${count} blocks but contains ${actual}.`,
      });
    }
  }
  if (!complete) return;
  for (const [path, count] of counts) {
    if (!covered.has(path))
      report({
        code: "review-batch",
        message: `Add a review batch for ${path}.`,
      });
    if (count > maxBatchBlocks) {
      report({
        code: "batch-size",
        message: `Batch for ${path} contains ${count} blocks; the limit is ${maxBatchBlocks}. Split the batch across spec documents.`,
      });
    }
  }
}

function text(cell: TableCell | undefined): string | undefined {
  const node = cell?.children[0];
  return cell?.children.length === 1 && node?.type === "text"
    ? node.value.trim()
    : undefined;
}

function oneLink(cell: TableCell | undefined): string | undefined {
  const node = cell?.children[0];
  return cell?.children.length === 1 && node?.type === "link"
    ? localPath(node.url)
    : undefined;
}

function evidenceLinks(cell: TableCell | undefined): string[] | undefined {
  if (!cell) return undefined;
  const urls: string[] = [];
  let expectsLink = true;
  for (const node of cell.children) {
    if (expectsLink && node.type === "link") urls.push(node.url);
    else if (expectsLink || node.type !== "text" || node.value.trim() !== ",")
      return undefined;
    expectsLink = !expectsLink;
  }
  return expectsLink ? undefined : urls;
}

function localPath(url: string): string | undefined {
  const pathOnly = url.split(/[?#]/u, 1)[0];
  if (!pathOnly) return undefined;
  let relative: string;
  try {
    relative = decodeURIComponent(pathOnly);
  } catch {
    return undefined;
  }
  if (relative.startsWith("/") || /[\\:]/u.test(relative)) return undefined;
  for (let index = 0; index < relative.length; index++) {
    if (relative.charCodeAt(index) < 32) return undefined;
  }
  const path = posix.join(specDirectory, relative);
  return path === ".." || path.startsWith("../") ? undefined : path;
}

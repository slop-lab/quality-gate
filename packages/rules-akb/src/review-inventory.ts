import { posix } from "node:path";
import type { FileSystemProvider } from "@slop-lab/qg-core";
import type { Table, TableCell, TableRow } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { gfmTable } from "micromark-extension-gfm-table";
import { isManagedAnchor } from "./managed-markdown.js";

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
  specDirectory: string,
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

  function rows(
    section: string,
    expected: string[],
    split = false,
  ): TableRow[] | undefined {
    const found = sections.get(section);
    if (
      !found?.tables.length ||
      (!split && (found.headings !== 1 || found.tables.length !== 1))
    ) {
      report({
        code: "inventory-table",
        line: found?.line,
        message: `Expected ${split ? "at least one" : "one"} ${section} table with columns: ${expected.join(", ")}.`,
      });
      return undefined;
    }
    const result: TableRow[] = [];
    for (const table of found.tables) {
      const header = table.children[0];
      if (
        header?.children.length !== expected.length ||
        expected.some(
          (label, column) => text(header.children[column]) !== label,
        )
      ) {
        report({
          code: "inventory-table",
          line: table.position?.start.line,
          message: `Expected ${section} columns: ${expected.join(", ")}.`,
        });
        return undefined;
      }
      result.push(...table.children.slice(1));
    }
    return result;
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
      const titlePath = oneLink(title, specDirectory);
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
      const urls = linkList(evidenceCell);
      if (!urls) {
        report({
          code: "evidence",
          line,
          message: `Evidence for ${id} must be a comma-separated list of Markdown file links.`,
        });
      } else {
        for (const url of urls) {
          const path = localPath(url, specDirectory);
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

  const batches = rows("Proposed review batches", batchHeaders, true);
  if (!batches) return;
  const counts = new Map<string, number>();
  for (const block of blocks.values())
    counts.set(block.path, (counts.get(block.path) ?? 0) + 1);
  const scopes: Batch[] = [];
  for (const row of batches) {
    const line = row.position?.start.line;
    const [, scope, countCell] = row.children;
    const paths = linkList(scope)?.map((url) => localPath(url, specDirectory));
    const count = Number(text(countCell));
    if (
      row.children.length !== batchHeaders.length ||
      !paths?.length ||
      !paths.every(
        (path): path is string =>
          path?.startsWith(`${specDirectory}/`) === true &&
          path.endsWith(".md") &&
          posix.basename(path) !== "DIRECTORY.md" &&
          path !== `${specDirectory}/review-inventory.md`,
      ) ||
      new Set(paths).size !== paths.length ||
      !/^[1-9][0-9]*$/u.test(text(countCell) ?? "") ||
      !Number.isSafeInteger(count)
    ) {
      report({
        code: "review-batch",
        line,
        message:
          "Expected four columns, one or more comma-separated spec document links, and a positive block count.",
      });
      continue;
    }
    if (count > maxBatchBlocks) {
      report({
        code: "batch-size",
        line,
        message: `Batch lists ${count} blocks; the limit is ${maxBatchBlocks}. Split it into smaller batches.`,
      });
    }
    const missing = complete ? paths.filter((path) => !counts.has(path)) : [];
    if (missing.length) {
      report({
        code: "review-batch",
        line,
        message: `Batch scope has no managed blocks: ${missing.join(", ")}.`,
      });
    } else scopes.push({ paths, count, line });
  }
  if (complete) checkBatchCoverage(scopes, counts, report);
}

interface Batch {
  paths: string[];
  count: number;
  line?: number;
}

function checkBatchCoverage(
  batches: Batch[],
  remaining: Map<string, number>,
  report: Report,
) {
  // Match each requested slot to a distinct block in its scope. Move an earlier
  // assignment when an overlapping batch has fewer choices of document.
  const assigned = new Map<string, Map<Batch, number>>();
  function assign(batch: Batch, visited: Set<string>): boolean {
    for (const path of batch.paths) {
      if (visited.has(path)) continue;
      visited.add(path);
      const free = remaining.get(path) ?? 0;
      let owners = assigned.get(path);
      if (!owners) {
        owners = new Map();
        assigned.set(path, owners);
      }
      if (free > 0) {
        remaining.set(path, free - 1);
      } else {
        let moved = false;
        for (const [other, count] of owners) {
          if (other === batch || !assign(other, visited)) continue;
          if (count === 1) owners.delete(other);
          else owners.set(other, count - 1);
          moved = true;
          break;
        }
        if (!moved) continue;
      }
      owners.set(batch, (owners.get(batch) ?? 0) + 1);
      return true;
    }
    return false;
  }
  for (const batch of batches) {
    let used = 0;
    while (used < batch.count && assign(batch, new Set())) used++;
    if (used !== batch.count) {
      report({
        code: "review-batch",
        line: batch.line,
        message: `Batch for ${batch.paths.join(", ")} lists ${batch.count} blocks but only ${used} can be assigned without double counting.`,
      });
    }
  }
  for (const [path, count] of remaining) {
    if (count)
      report({
        code: "review-batch",
        message: `Add ${count} unassigned blocks from ${path} to the review batches.`,
      });
  }
}

function text(cell: TableCell | undefined): string | undefined {
  const node = cell?.children[0];
  return cell?.children.length === 1 && node?.type === "text"
    ? node.value.trim()
    : undefined;
}

function oneLink(
  cell: TableCell | undefined,
  directory: string,
): string | undefined {
  const node = cell?.children[0];
  return cell?.children.length === 1 && node?.type === "link"
    ? localPath(node.url, directory)
    : undefined;
}

function linkList(cell: TableCell | undefined): string[] | undefined {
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

function localPath(url: string, directory: string): string | undefined {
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
  const path = posix.join(directory, relative);
  return path === ".." || path.startsWith("../") ? undefined : path;
}

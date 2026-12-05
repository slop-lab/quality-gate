import { DocumentSuppressions } from "@slop-lab/qg-core";
import { fromMarkdown } from "mdast-util-from-markdown";

export const directoryMdFilename = "DIRECTORY.md";
export const directoryMdRuleId = "docs/directory-md-policy";

export type DirectoryMdMode = "concise" | "detailed";

const headings = {
  Overview: { depth: 2, order: 1 },
  Purpose: { depth: 3, order: 2 },
  Rationale: { depth: 3, order: 3 },
  Responsibilities: { depth: 3, order: 4 },
  "Integration Review": { depth: 3, order: 5 },
  Implementation: { depth: 3, order: 5 },
  Directories: { depth: 2, order: 6 },
  Files: { depth: 2, order: 7 },
  Details: { depth: 2, order: 8 },
} as const;
const conciseSections = ["Overview"] as const;
const detailedSections = [
  ...conciseSections,
  "Purpose",
  "Rationale",
  "Responsibilities",
] as const;
const roleHeadings = {
  "integration-review": "Integration Review",
  implementation: "Implementation",
} as const;

type Section = keyof typeof headings;
export interface DirectoryMdEntry {
  pattern: string;
  line: number;
  allowsUntracked: boolean;
}

function isSection(name: string): name is Section {
  return Object.hasOwn(headings, name);
}

function validPattern(pattern: string): boolean {
  return (
    !/^[a-z]:|[\\\t\r\n]/i.test(pattern) &&
    pattern
      .replace(/\/$/, "")
      .split("/")
      .every((part) => part && part !== "." && part !== "..")
  );
}

/** Shared parser for the rule and read-only navigation tools. */
export function parseDirectoryMd(
  content: string,
  mode: DirectoryMdMode = "concise",
) {
  if (mode !== "concise" && mode !== "detailed")
    throw new Error(`${directoryMdRuleId}: mode must be concise or detailed.`);
  const comments = new DocumentSuppressions(content).directives;
  const lineDirectives = new Map<number, number>();
  const parts: string[] = [];
  let offset = 0;
  for (const comment of comments) {
    parts.push(content.slice(offset, comment.offset));
    const raw = content.slice(comment.offset, comment.endOffset);
    parts.push(raw.replace(/[^\r\n]/g, ""));
    if (
      comment.command === "qg-suppress-line" &&
      comment.ruleIds.includes(directoryMdRuleId) &&
      comment.reason &&
      !/[\r\n]/.test(raw) &&
      /^[ \t]*(?:[\r\n]|$)/.test(content.slice(comment.endOffset))
    ) {
      lineDirectives.set(comment.line, comment.column);
    }
    offset = comment.endOffset;
  }
  parts.push(content.slice(offset));
  const visible = parts.join("");
  const lines = visible.split(/\r\n|\r|\n/);
  const issues: { line: number; message: string }[] = [];
  const entries: DirectoryMdEntry[] = [];
  const sections = new Map<
    Section,
    { start: number; end: number; body: boolean }
  >();
  const patterns = new Set<string>();
  const nodes = fromMarkdown(visible).children;
  const title = nodes[0];
  const titleEnd =
    title?.type === "heading" && title.depth === 1 && title.children.length
      ? (title.position?.end.line ?? 1)
      : 0;
  if (!titleEnd)
    issues.push({
      line: 1,
      message: "Start with one level-one directory title.",
    });

  let active: Section | undefined;
  let order = 0;
  for (const node of nodes.slice(titleEnd ? 1 : 0)) {
    const line = node.position?.start.line ?? 1;
    if (node.type === "heading") {
      if (active) {
        const section = sections.get(active);
        if (section) section.end = line - 1;
      }
      active = undefined;
      const name =
        node.children.length === 1 && node.children[0]?.type === "text"
          ? node.children[0].value
          : "";
      if (!isSection(name) || node.depth !== headings[name].depth) {
        issues.push({
          line,
          message: "Unknown DIRECTORY.md heading or incorrect heading level.",
        });
      } else if (sections.has(name) || headings[name].order < order) {
        issues.push({
          line,
          message: `Duplicate or out-of-order heading: ${name}.`,
        });
      } else {
        active = name;
        order = headings[name].order;
        sections.set(name, { start: line, end: lines.length, body: false });
      }
      continue;
    }
    if (!active) {
      issues.push({
        line,
        message: "Put directory content under an allowed heading.",
      });
      continue;
    }
    const section = sections.get(active);
    if (section) section.body ||= node.type !== "html";
    if (active !== "Directories" && active !== "Files") continue;
    if (node.type !== "list" || node.ordered) {
      issues.push({
        line,
        message: `Use only inventory bullets under ${active}.`,
      });
      continue;
    }
    for (const item of node.children) {
      const itemLine = item.position?.start.line ?? line;
      const row = lines[itemLine - 1]?.trimEnd() ?? "";
      const match = /^- `([^`]+)`: (\S.*)$/.exec(row);
      const pattern = match?.[1];
      if (
        !pattern ||
        !validPattern(pattern) ||
        item.position?.end.line !== itemLine
      ) {
        issues.push({
          line: itemLine,
          message:
            "Use a single-line '- `relative/path`: description' inventory bullet.",
        });
      } else if (pattern.endsWith("/") !== (active === "Directories")) {
        issues.push({
          line: itemLine,
          message:
            active === "Directories"
              ? "Directory inventory patterns must end with '/'."
              : "Put directory inventory patterns under Directories, not Files.",
        });
      } else if (patterns.has(pattern)) {
        issues.push({
          line: itemLine,
          message: `Duplicate inventory pattern: ${pattern}.`,
        });
      } else {
        patterns.add(pattern);
        entries.push({
          pattern,
          line: itemLine,
          allowsUntracked: (lineDirectives.get(itemLine) ?? 0) > row.length,
        });
      }
    }
  }
  for (const name of mode === "detailed" ? detailedSections : conciseSections) {
    if (!sections.has(name))
      issues.push({ line: 1, message: `Missing required heading: ${name}.` });
  }
  for (const [name, section] of sections) {
    if (
      name !== "Files" &&
      name !== "Directories" &&
      !section.body &&
      (name !== "Overview" ||
        !(
          sections.has("Purpose") ||
          sections.has("Rationale") ||
          sections.has("Responsibilities")
        ))
    ) {
      issues.push({
        line: section.start,
        message: `Add content under ${name}.`,
      });
    }
  }

  return {
    issues,
    entries,
    render(
      options: { role?: keyof typeof roleHeadings; details?: boolean } = {},
    ): string {
      const output = [lines.slice(0, titleEnd).join("\n").trimEnd()];
      for (const [name, section] of sections) {
        if (
          headings[name].order === 5 &&
          (!options.role || roleHeadings[options.role] !== name)
        )
          continue;
        if (!options.details && (name === "Files" || name === "Details"))
          continue;
        output.push(
          lines
            .slice(section.start - 1, section.end)
            .join("\n")
            .trimEnd(),
        );
      }
      return output.filter(Boolean).join("\n\n");
    },
  };
}

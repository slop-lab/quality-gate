import { createHash } from "node:crypto";
import type { RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { canonicalBody, definitionsIn, hasCanonicalBody } from "./canonical.js";

const anchorSyntax = "[a-z][a-z0-9]*(?:-[a-z0-9]+)*";
const anchorPattern = new RegExp(`^${anchorSyntax}$`, "u");
const reserved = /^[ \t]*<!--[ \t]*\/?akb-spec(?=[: \t]|-->|$)/u;
const headerPattern = /^<!-- akb-spec:format:v(0|[1-9][0-9]*) -->[ \t]*$/u;
const controlPattern = new RegExp(
  `^<!-- (/?)akb-spec:v(0|[1-9][0-9]*):(${anchorSyntax}) -->[ \\t]*$`,
  "u",
);

export function isManagedAnchor(anchor: string): boolean {
  return anchor.length <= 96 && anchorPattern.test(anchor);
}

export type ManagedMarkdownIssue =
  | "invalid-source"
  | "missing-format"
  | "unsupported-version"
  | "malformed-marker"
  | "duplicate-format"
  | "duplicate-anchor"
  | "nested-block"
  | "unexpected-close"
  | "mismatched-close"
  | "unclosed-block"
  | "empty-block";

export class ManagedMarkdownError extends Error {
  constructor(
    readonly code: ManagedMarkdownIssue,
    readonly offset: number,
    readonly detail: string,
    readonly path?: string,
  ) {
    super(
      path === undefined
        ? `${detail} at offset ${offset}`
        : `${path}:${offset}: ${detail}`,
    );
    this.name = "ManagedMarkdownError";
  }
}

export interface BlockRange {
  readonly anchor: string;
  /** Half-open UTF-16 offsets in the original input. */
  readonly span: {
    readonly start: number;
    readonly contentStart: number;
    readonly contentEnd: number;
    readonly end: number;
  };
}

export interface ManagedBlock extends BlockRange {
  readonly canonical: string;
  readonly digest: `sha256:${string}`;
}

type Control =
  | { kind: "header"; offset: number }
  | { kind: "open" | "close"; anchor: string; offset: number; next: number };

/** Parse a complete enrolled document. Never return partial blocks on error. */
export function parseManagedMarkdown(
  markdown: string,
  path?: string,
): readonly ManagedBlock[] {
  return parseDocument(markdown, path, true);
}

/** Rule scans need only locations, not serialized or hashed bodies. */
export function parseBlockRanges(
  markdown: string,
  path: string,
): readonly BlockRange[] {
  return parseDocument(markdown, path, false);
}

function parseDocument(
  markdown: string,
  path: string | undefined,
  includeCanonical: true,
): ManagedBlock[];
function parseDocument(
  markdown: string,
  path: string | undefined,
  includeCanonical: false,
): BlockRange[];
function parseDocument(
  markdown: string,
  path: string | undefined,
  includeCanonical: boolean,
): BlockRange[] {
  function fail(
    code: ManagedMarkdownIssue,
    offset: number,
    detail: string,
  ): never {
    throw new ManagedMarkdownError(code, offset, detail, path);
  }
  if (
    markdown.startsWith("\uFEFF") ||
    markdown.includes("\0") ||
    !markdown.isWellFormed()
  ) {
    fail(
      "invalid-source",
      0,
      "Expected Unicode text without a BOM, NUL, or unpaired surrogate",
    );
  }

  const source = markdown.replace(/\r\n?/gu, "\n");
  const originalLineStarts =
    source.length === markdown.length ? undefined : lineStarts(markdown);
  const nodes = fromMarkdown(source).children;

  function control(node: RootContent | undefined): Control | undefined {
    if (node?.type !== "html" || !reserved.test(node.value)) return undefined;
    const position = node.position;
    const start = position?.start.offset;
    if (!position || start === undefined)
      throw new Error("Missing Markdown marker position");
    const { line, column } = position.start;
    const offset =
      (originalLineStarts?.[line - 1] ?? start) +
      (originalLineStarts ? column - 1 : 0);
    const newline = source.indexOf("\n", start);
    const text = source.slice(start, newline === -1 ? undefined : newline);
    const header = headerPattern.exec(text);
    const marker = header ? null : controlPattern.exec(text);
    const version = header?.[1] ?? marker?.[2];
    if (column !== 1 || line !== position.end.line || version === undefined) {
      fail("malformed-marker", offset, "Invalid AKB control comment");
    }
    if (version !== "1")
      fail(
        "unsupported-version",
        offset,
        `Unsupported AKB Markdown format v${version}`,
      );
    if (header) return { kind: "header", offset };
    const anchor = marker?.[3];
    if (!anchor || !isManagedAnchor(anchor))
      fail("malformed-marker", offset, "Invalid AKB anchor");
    return {
      kind: marker?.[1] === "/" ? "close" : "open",
      anchor,
      offset,
      next:
        newline === -1
          ? markdown.length
          : (originalLineStarts?.[line] ?? newline + 1),
    };
  }

  const header = control(nodes[0]);
  if (header?.kind !== "header" || header.offset !== 0) {
    fail(
      "missing-format",
      0,
      "Expected an AKB format comment on the first line",
    );
  }

  const seen = new Set<string>();
  const blocks: BlockRange[] = [];
  let definitions: ReturnType<typeof definitionsIn> | undefined;
  let open:
    | { anchor: string; offset: number; next: number; firstNode: number }
    | undefined;
  for (let index = 1; index < nodes.length; index++) {
    const marker = control(nodes[index]);
    if (!marker) continue;
    const { offset } = marker;
    if (marker.kind === "header")
      fail(
        "duplicate-format",
        offset,
        "Unexpected additional AKB format comment",
      );
    const { anchor } = marker;
    if (marker.kind === "open") {
      if (open)
        fail(
          "nested-block",
          offset,
          `Cannot open ${anchor} inside ${open.anchor}`,
        );
      if (seen.has(anchor))
        fail("duplicate-anchor", offset, `Duplicate anchor ${anchor}`);
      seen.add(anchor);
      open = { ...marker, firstNode: index + 1 };
      continue;
    }
    if (!open) fail("unexpected-close", offset, `No opener for ${anchor}`);
    if (open.anchor !== anchor)
      fail(
        "mismatched-close",
        offset,
        `Expected close for ${open.anchor}, not ${anchor}`,
      );
    if (!hasCanonicalBody(nodes, open.firstNode, index)) {
      fail("empty-block", open.offset, `No normative content in ${anchor}`);
    }
    const span = {
      start: open.offset,
      contentStart: open.next,
      contentEnd: offset,
      end: marker.next,
    };
    if (includeCanonical) {
      definitions ??= definitionsIn(nodes);
      const canonical = JSON.stringify(
        canonicalBody(nodes, definitions, open.firstNode, index),
      );
      const digest = createHash("sha256")
        .update("AKB-MANAGED-MARKDOWN-v1\n")
        .update(canonical)
        .digest("hex");
      const block: ManagedBlock = {
        anchor,
        span,
        canonical,
        digest: `sha256:${digest}`,
      };
      blocks.push(block);
    } else {
      blocks.push({ anchor, span });
    }
    open = undefined;
  }
  if (open) fail("unclosed-block", open.offset, `No closer for ${open.anchor}`);
  return blocks;
}

export function lineStarts(source: string): number[] {
  const starts = [0];
  const newline = /\r\n|[\r\n]/gu;
  while (newline.exec(source)) starts.push(newline.lastIndex);
  return starts;
}

export function lineAt(starts: readonly number[], offset: number): number {
  let low = 0;
  let high = starts.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((starts[middle] ?? Infinity) <= offset) low = middle + 1;
    else high = middle;
  }
  return low;
}

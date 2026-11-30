import type { Definition, PhrasingContent, RootContent } from "mdast";

type Value = string | number | boolean | null | Value[];
type Definitions = ReadonlyMap<string, Definition>;

export function definitionsIn(nodes: readonly RootContent[]): Definitions {
  const definitions = new Map<string, Definition>();
  function visit(children: readonly RootContent[]) {
    for (const node of children) {
      if (node.type === "definition" && !definitions.has(node.identifier)) {
        definitions.set(node.identifier, node);
      } else if (
        node.type === "blockquote" ||
        node.type === "list" ||
        node.type === "listItem"
      ) {
        visit(node.children);
      }
    }
  }
  visit(nodes);
  return definitions;
}

/** Only root comments and paragraphs with no canonical inline nodes can disappear. */
export function hasCanonicalBody(
  nodes: readonly RootContent[],
  start: number,
  end: number,
): boolean {
  for (let index = start; index < end; index++) {
    const node = nodes[index];
    if (!node) throw new Error("Invalid Markdown node range");
    if (node.type === "html") {
      if (!isCommentOnly(node.value)) return true;
    } else if (
      node.type !== "paragraph" ||
      node.children.some((child) => {
        if (child.type === "text") return /[^ \t\r\n]/u.test(child.value);
        return child.type !== "html" || !isCommentOnly(child.value);
      })
    ) {
      return true;
    }
  }
  return false;
}

export function canonicalBody(
  nodes: readonly RootContent[],
  definitions: Definitions,
  start = 0,
  end = nodes.length,
): Value[] {
  const result: Value[] = [];
  for (let index = start; index < end; index++) {
    const node = nodes[index];
    switch (node?.type) {
      case "paragraph": {
        const content = inline(node.children, definitions);
        if (content.length) result.push(["paragraph", content]);
        break;
      }
      case "heading":
        result.push([
          "heading",
          node.depth,
          inline(node.children, definitions),
        ]);
        break;
      case "blockquote":
        result.push(["blockquote", canonicalBody(node.children, definitions)]);
        break;
      case "list":
        result.push([
          "list",
          node.ordered ?? false,
          node.start ?? null,
          node.spread ?? false,
          canonicalBody(node.children, definitions),
        ]);
        break;
      case "listItem":
        result.push([
          "item",
          node.spread ?? false,
          canonicalBody(node.children, definitions),
        ]);
        break;
      case "code":
        result.push(["code", node.lang ?? null, node.meta ?? null, node.value]);
        break;
      case "definition":
        result.push([
          "definition",
          node.identifier,
          node.url,
          node.title ?? null,
        ]);
        break;
      case "thematicBreak":
        result.push(["thematicBreak"]);
        break;
      case "html":
        if (!isCommentOnly(node.value)) result.push(["html", node.value]);
        break;
      default:
        throw new Error(`Unexpected Markdown block node: ${node?.type}`);
    }
  }
  return result;
}

function isCommentOnly(text: string): boolean {
  const space = /[ \t\n]*/y;
  let cursor = 0;
  let found = false;
  for (;;) {
    space.lastIndex = cursor;
    space.test(text);
    cursor = space.lastIndex;
    if (cursor === text.length) return found;
    if (!text.startsWith("<!--", cursor)) return false;
    const end = text.indexOf("-->", cursor + 4);
    if (end === -1) return false;
    const payload = text.slice(cursor + 4, end);
    if (/^(?:>|->)|<!-$|<!--|--!>/u.test(payload)) return false;
    found = true;
    cursor = end + 3;
  }
}

function hasOpaqueHtml(nodes: readonly PhrasingContent[]): boolean {
  return nodes.some((node) => {
    switch (node.type) {
      case "html":
        return !isCommentOnly(node.value);
      case "emphasis":
      case "strong":
      case "link":
      case "linkReference":
        return hasOpaqueHtml(node.children);
      default:
        return false;
    }
  });
}

function inline(
  nodes: readonly PhrasingContent[],
  definitions: Definitions,
  opaque = hasOpaqueHtml(nodes),
  outer = true,
): Value[] {
  const result: Value[] = [];
  let pending = "";
  function flush(last: boolean) {
    if (!opaque) {
      pending = pending.replace(/[ \t\r\n]+/gu, " ");
      if (outer && !result.length) pending = pending.replace(/^ /u, "");
      if (outer && last) pending = pending.replace(/ $/u, "");
    }
    if (pending) result.push(["text", pending]);
    pending = "";
  }
  for (const node of nodes) {
    if (node.type === "text") {
      pending += node.value;
      continue;
    }
    if (node.type === "html" && !opaque) continue;
    flush(false);
    switch (node.type) {
      case "emphasis":
      case "strong":
        result.push([
          node.type,
          inline(node.children, definitions, opaque, false),
        ]);
        break;
      case "link":
      case "linkReference": {
        const target =
          node.type === "link" ? node : definitions.get(node.identifier);
        if (!target)
          throw new Error(
            `Missing parsed reference definition: ${node.type === "linkReference" ? node.identifier : ""}`,
          );
        result.push([
          "link",
          target.url,
          target.title ?? null,
          inline(node.children, definitions, opaque, false),
        ]);
        break;
      }
      case "image":
      case "imageReference": {
        const target =
          node.type === "image" ? node : definitions.get(node.identifier);
        if (!target)
          throw new Error(
            `Missing parsed reference definition: ${node.type === "imageReference" ? node.identifier : ""}`,
          );
        result.push([
          "image",
          target.url,
          target.title ?? null,
          node.alt ?? "",
        ]);
        break;
      }
      case "break":
        result.push(["break"]);
        break;
      case "inlineCode":
      case "html":
        result.push([node.type, node.value]);
        break;
      default:
        throw new Error(`Unexpected Markdown inline node: ${node.type}`);
    }
  }
  flush(true);
  return result;
}

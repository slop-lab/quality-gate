import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  ManagedMarkdownError,
  type ManagedMarkdownIssue,
  parseManagedMarkdown,
} from "./index.js";

const vectors: {
  name: string;
  anchor: string;
  markdown: string;
  equivalent: string;
  canonical: string;
  digest: string;
}[] = JSON.parse(
  readFileSync(new URL("../test/golden-v1.json", import.meta.url), "utf8"),
);

for (const {
  name,
  anchor,
  markdown,
  equivalent,
  canonical,
  digest,
} of vectors) {
  test(`AKB golden: ${name}`, () => {
    for (const source of [markdown, equivalent]) {
      assert.deepEqual(
        parseManagedMarkdown(source).map(({ span: _, ...block }) => block),
        [{ anchor, canonical, digest }],
      );
    }
  });
}

const header = "<!-- akb-spec:format:v1 -->\n";
const open = (id: string) => `<!-- akb-spec:v1:${id} -->\n`;
const close = (id: string) => `<!-- /akb-spec:v1:${id} -->\n`;
const doc = (body: string, id = "example") =>
  `${header + open(id) + body}\n${close(id)}`;

test("reports AKB v1 syntax failures without returning partial results", () => {
  const valid = doc("Body");
  const cases: [string, ManagedMarkdownIssue][] = [
    ["", "missing-format"],
    [`\n${valid}`, "missing-format"],
    [`\uFEFF${valid}`, "invalid-source"],
    [doc("NUL\0"), "invalid-source"],
    [doc("Unpaired surrogate \uD800"), "invalid-source"],
    [header.replace("v1", "v2"), "unsupported-version"],
    [valid.replace("v1:example", "v9:example"), "unsupported-version"],
    [valid.replace("v1:example", "v01:example"), "malformed-marker"],
    [valid + header, "duplicate-format"],
    [valid + valid.slice(header.length), "duplicate-anchor"],
    [
      header +
        open("outside") +
        open("inside") +
        "Body\n" +
        close("inside") +
        close("outside"),
      "nested-block",
    ],
    [header + close("example"), "unexpected-close"],
    [valid.replace(close("example"), close("wrong")), "mismatched-close"],
    [doc("Body\n```"), "unclosed-block"],
    [valid.slice(0, -close("example").length), "unclosed-block"],
    [doc("<!-- Only a comment -->"), "empty-block"],
    [doc(" \t"), "empty-block"],
    [valid.replace(open("example"), ` ${open("example")}`), "malformed-marker"],
    [
      valid.replace(
        open("example"),
        "<!-- akb-spec:v1:example --> trailing text\n",
      ),
      "malformed-marker",
    ],
    [
      valid.replace(open("example"), "<!-- akb-spec:v1:\nexample -->\n"),
      "malformed-marker",
    ],
    [doc("Body", "not--valid"), "malformed-marker"],
    [doc("Body", "a".repeat(97)), "malformed-marker"],
  ];
  for (const [source, code] of cases) {
    assert.throws(
      () => parseManagedMarkdown(source),
      (error) => error instanceof ManagedMarkdownError && error.code === code,
      JSON.stringify(source),
    );
  }
});

test("ignores literal controls and preserves spans over mixed line endings", () => {
  const example = "<!-- akb-spec:v7:literal -->";
  const opener = `${open("example").trimEnd()} \t\r\n`;
  const closer = `${close("example").trimEnd()} \r`;
  const prefix = `${header}External \u{1f9ea}\r\n\r`;
  const body = [
    `\`${example}\``,
    `    ${example}`,
    `> ${example}`,
    `- List\n  ${example}`,
    `~~~md\n${example}\n~~~`,
    `<script>\n${example}\n</script>\n`,
    "Body\r\n",
  ].join("\r\n\r\n");
  const source = `${prefix + opener + body + closer}Unmanaged`;
  const blocks = parseManagedMarkdown(source);
  assert.deepEqual(
    blocks.map((block) => block.anchor),
    ["example"],
  );
  assert.deepEqual(blocks[0]?.span, {
    start: prefix.length,
    contentStart: prefix.length + opener.length,
    contentEnd: source.length - closer.length - "Unmanaged".length,
    end: source.length - "Unmanaged".length,
  });
  assert.equal(
    parseManagedMarkdown(doc("Body").trimEnd())[0]?.span.end,
    doc("Body").trimEnd().length,
  );
});

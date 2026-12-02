// @ts-check
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const chromium = process.env.CHROMIUM_EXECUTABLE;

test("Wikai CSS cascade in Chromium", async (t) => {
  if (!chromium) {
    t.skip("Set CHROMIUM_EXECUTABLE to Debian Chromium");
    return;
  }
  const root = await mkdtemp(join(tmpdir(), "qg-wikai-css-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const page = join(root, "index.html");
  await writeFile(
    page,
    `<!doctype html>
<style id="headings">
.empty-state h2 { margin: 0; }
dialog h2 { margin: 4px 0 0; }
</style>
<style id="layout">
[hidden] { display: none !important; }
dialog label { display: grid; }
.entry { display: grid; }
</style>
<section class="empty-state"><h2>Empty queue</h2></section>
<dialog open><form><h2>Publish changes</h2><header><h2>Review publication</h2></header>
<label id="control" hidden>Redirect URL <input></label></form></dialog>
<ol><li id="result" class="entry" hidden>A filtered result</li></ol>
<script>
const titles = Array.from(document.querySelectorAll("h2"));
const targets = Array.from(document.querySelectorAll("#control, #result"));
const margins = () => titles.map((title) => getComputedStyle(title).marginTop);
const display = () => targets.map((target) => getComputedStyle(target).display);
const matches = titles.map((title) => [
  title.matches(".empty-state h2"), title.matches("dialog h2")
]);
const originalMargins = margins();
const originalHidden = display();
const layout = document.querySelector("#layout");
layout.textContent = layout.textContent.replace(" !important", "");
const unsafeHidden = display();
layout.textContent = layout.textContent
  .replace("dialog label", "dialog label:where(:not([hidden]))")
  .replace(".entry", ".entry:where(:not([hidden]))");
const fixedHidden = display();
for (const target of targets) target.removeAttribute("hidden");
const fixedVisible = display();
const headings = document.querySelector("#headings");
const pinnedSelector = "dialog > form > :is(h2, header > h2)";
const pinnedMatches = titles.map((title) => title.matches(pinnedSelector));
headings.textContent = headings.textContent.replace(
  "dialog h2", "dialog h2:where(dialog > form > h2, dialog > form > header > h2)"
);
const fixedMargins = margins();
document.title = encodeURIComponent(JSON.stringify({
  matches, pinnedMatches, originalMargins, fixedMargins, originalHidden, unsafeHidden,
  fixedHidden, fixedVisible
}));
</script>`,
  );
  const { stdout } = await promisify(execFile)(
    chromium,
    [
      "--headless",
      "--no-sandbox",
      "--disable-background-networking",
      "--dump-dom",
      pathToFileURL(page).href,
    ],
    { timeout: 30_000 },
  );
  const rendered = stdout.match(/<title>([^<]*)<\/title>/)?.[1];
  assert.ok(rendered, "Chromium did not return the computed styles");
  assert.deepEqual(JSON.parse(decodeURIComponent(rendered)), {
    matches: [
      [true, false],
      [false, true],
      [false, true],
    ],
    pinnedMatches: [false, true, false],
    originalMargins: ["0px", "4px", "4px"],
    fixedMargins: ["0px", "4px", "4px"],
    originalHidden: ["none", "none"],
    unsafeHidden: ["none", "grid"],
    fixedHidden: ["none", "none"],
    fixedVisible: ["grid", "grid"],
  });
});

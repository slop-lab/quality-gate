// @ts-check
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdir, readFile, rename, symlink } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { createFixture } from "@slop-lab/qg-rule-test-utils";

const exec = promisify(execFile);
const cli = fileURLToPath(
  new URL("../packages/cli/dist/index.mjs", import.meta.url),
);

/** @param {URL} source @param {string[]} paths @param {import('node:test').TestContext} t */
async function exampleFixture(source, paths, t) {
  const files = await Promise.all(
    paths.map(async (path) => [
      path,
      await readFile(new URL(path, source), "utf8"),
    ]),
  );
  const fixture = await createFixture(Object.fromEntries(files));
  t.after(() => fixture.cleanup());
  const options = { cwd: fixture.root };
  await exec("git", ["init", "--quiet"], options);
  await exec("git", ["add", "--", ...paths], options);
  return fixture;
}

test("external rule example works as a local file and as an installed package", async (t) => {
  const source = new URL("../examples/external-rules/", import.meta.url);
  const note = "notes/meeting-notes.md";
  const fixture = await exampleFixture(
    source,
    [".gitattributes", "README.md", "qg.config.yaml", "rules.mjs", note],
    t,
  );
  const cwd = fixture.root;
  await fixture.write(
    "package.json",
    '{"name":"notes-project","private":true}',
  );
  await mkdir(fixture.path("node_modules/@slop-lab"), { recursive: true });
  await symlink(
    fileURLToPath(new URL("../packages/core/", import.meta.url)),
    fixture.path("node_modules/@slop-lab/qg-core"),
    "junction",
  );
  await fixture.write(
    "node_modules/@example/qg-notes/package.json",
    JSON.stringify({
      name: "@example/qg-notes",
      exports: { "./notes": { import: "./rules.mjs" } },
    }),
  );
  await fixture.write(
    "node_modules/@example/qg-notes/rules.mjs",
    await fixture.read("rules.mjs"),
  );

  const config = await fixture.read("qg.config.yaml");
  /** @param {...string} args */
  const run = (...args) =>
    exec(process.execPath, [cli, ...args, "--root", cwd]);
  const check = () =>
    run("check", "--full", "--rules-only", "--format", "json");
  const broken = "notes/Meeting Notes.md";
  for (const module of ["./rules.mjs", "@example/qg-notes/notes"]) {
    await fixture.write(
      "qg.config.yaml",
      config.replace("./rules.mjs", module),
    );
    await rename(fixture.path(note), fixture.path(broken));
    await assert.rejects(check(), (error) => {
      const { code, stdout } = /** @type {{ code: number, stdout: string }} */ (
        error
      );
      assert.equal(code, 1);
      /** @type {{ diagnostics: { ruleId: string, path?: string, severity: string }[] }} */
      const { diagnostics } = JSON.parse(stdout);
      assert.ok(
        diagnostics.some(
          ({ ruleId, path, severity }) =>
            ruleId === "example/note-name" &&
            path === broken &&
            severity === "error",
        ),
      );
      return true;
    });
    await rename(fixture.path(broken), fixture.path(note));
    assert.deepEqual(JSON.parse((await check()).stdout).diagnostics, []);
  }

  await fixture.write(
    "qg.config.yaml",
    config.replace("./rules.mjs", "@example/qg-notes/missing"),
  );
  await assert.rejects(run("rules", "--format", "json"), {
    code: 2,
    stdout: "",
    stderr:
      /Cannot resolve rule module "@example\/qg-notes\/missing".*check its exports/,
  });
});

test("directory example displays the requested role and rejects an unlisted path", async (t) => {
  const source = new URL("../examples/directory-md/", import.meta.url);
  const fixture = await exampleFixture(
    source,
    [
      ".gitattributes",
      "DIRECTORY.md",
      "README.md",
      "qg.config.yaml",
      "show.mjs",
    ],
    t,
  );
  const cwd = fixture.root;
  const show = fileURLToPath(new URL("show.mjs", source));
  const { stdout } = await exec(
    process.execPath,
    [show, "--role", "implementation", "--details", "."],
    { cwd },
  );
  assert.match(stdout, /^### Implementation$/m);
  assert.match(stdout, /`show\.mjs`/);
  assert.doesNotMatch(stdout, /^### Integration Review$/m);
  const args = [cli, "check", "--full", "--rules-only"];
  assert.equal((await exec(process.execPath, args, { cwd })).stdout, "PASS\n");
  await fixture.write("unlisted.txt", "New file.\n");
  await assert.rejects(exec(process.execPath, args, { cwd }), {
    stdout: /List unlisted\.txt in DIRECTORY\.md/,
  });
});

test("Markdown formatter outputs pass the same table policy as the original", async (t) => {
  const source = new URL("../examples/markdown-formatters/", import.meta.url);
  const fixture = await exampleFixture(
    source,
    [
      ".gitattributes",
      "README.md",
      "qg.config.yaml",
      "biome-format.json",
      "table.md",
    ],
    t,
  );
  const cwd = fixture.root;
  const args = [cli, "check", "--full", "--rules-only"];
  const check = () => exec(process.execPath, args, { cwd });
  const original = await fixture.read("table.md");
  assert.equal((await check()).stdout, "PASS\n");
  for (const command of [
    [
      "prettier/bin/prettier.cjs",
      "--prose-wrap",
      "preserve",
      "--print-width",
      "20",
    ],
    [
      "@biomejs/biome/bin/biome",
      "format",
      "--config-path=biome-format.json",
      "--line-width=20",
    ],
  ]) {
    const [bin, ...flags] = command;
    const executable = fileURLToPath(new URL(`node_modules/${bin}`, source));
    await fixture.write("table.md", original);
    await exec(
      process.execPath,
      [executable, ...flags, "--write", "table.md"],
      { cwd },
    );
    assert.notEqual(await fixture.read("table.md"), original);
    assert.equal((await check()).stdout, "PASS\n");
  }
});

test("real formatter adapters batch Prettier paths and select nested Biome config", async (t) => {
  const fixture = await createFixture({
    ".gitattributes": "* text=auto eol=lf\n",
    "README.md": "# Formatter fixture\n",
    ".prettierignore": "ignored.js\n",
    "a.js": "const a=1;\n",
    "spaced name.js": "const b=2;\n",
    "ignored.js": "const c=3;\n",
    "biome.json": '{"formatter":{"indentStyle":"tab"}}\n',
    "root.cts": "if (true) {\n\tconsole.log(1);\n}\n",
    "web/biome.json": '{"formatter":{"indentStyle":"space","indentWidth":4}}\n',
    "web/src/main.mts": "if (true) {\n    console.log(1);\n}\n",
    ".qg.yaml": JSON.stringify({
      ruleModules: ["@slop-lab/qg-rules-prettier", "@slop-lab/qg-rules-biome"],
      rules: {
        "external/prettier": ["error", { files: ["**/*.{js,jsx}"] }],
        "external/biome": ["error", { files: ["**/*.{cts,mts}"] }],
      },
      hooks: { preCommit: { installation: "off" } },
    }),
  });
  t.after(() => fixture.cleanup());
  await mkdir(fixture.path("node_modules"));
  for (const [pkg, source] of [
    ["prettier", "../examples/markdown-formatters/node_modules/prettier"],
    ["@biomejs", "../examples/markdown-formatters/node_modules/@biomejs"],
    ["@slop-lab", "../node_modules/@slop-lab"],
  ]) {
    await symlink(
      fileURLToPath(new URL(source, import.meta.url)),
      fixture.path(`node_modules/${pkg}`),
      "junction",
    );
  }
  const cwd = fixture.root;
  await exec("git", ["init", "--quiet"], { cwd });
  const run = () =>
    exec(
      process.execPath,
      [cli, "check", "--full", "--rules-only", "--format", "json"],
      { cwd },
    );
  await assert.rejects(run(), (error) => {
    const { stdout, stderr } = /** @type {{stdout: string, stderr: string}} */ (
      error
    );
    assert.ok(stdout, stderr);
    const result =
      /** @type {{ diagnostics: { ruleId: string, path: string }[] }} */ (
        JSON.parse(stdout)
      );
    assert.deepEqual(
      result.diagnostics.map(({ ruleId, path }) => [ruleId, path]),
      [
        ["external/prettier", "a.js"],
        ["external/prettier", "spaced name.js"],
      ],
    );
    return true;
  });
  assert.equal(await fixture.read("a.js"), "const a=1;\n");
  assert.equal(await fixture.read("spaced name.js"), "const b=2;\n");
});

// @ts-check
import { lstat, readFile, realpath } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import {
  directoryMdFilename,
  parseDirectoryMd,
} from "../../packages/rules-files/dist/index.mjs";

async function show() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      ancestors: { type: "boolean" },
      details: { type: "boolean" },
      role: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(
      "Usage: node show.mjs [--ancestors] [--details] [--role integration-review|implementation] <directory>",
    );
    return;
  }
  const [target] = positionals;
  if (target === undefined || positionals.length !== 1) {
    throw new Error("Provide one directory.");
  }
  const role = values.role;
  if (
    role !== undefined &&
    role !== "integration-review" &&
    role !== "implementation"
  ) {
    throw new Error("Role must be integration-review or implementation.");
  }
  const root = await realpath(process.cwd());
  const directory = await realpath(resolve(root, target));
  const targetRelative = relative(root, directory);
  if (
    targetRelative === ".." ||
    targetRelative.startsWith(`..${sep}`) ||
    isAbsolute(targetRelative)
  ) {
    throw new Error(
      "The directory must be inside the current working directory.",
    );
  }
  if (!(await lstat(directory)).isDirectory())
    throw new Error("The target must be a directory.");

  const directories = [directory];
  if (values.ancestors) {
    for (let current = directory; current !== root; ) {
      current = dirname(current);
      directories.push(current);
    }
    directories.reverse();
  }
  const output = [];
  for (const current of directories) {
    const path = resolve(current, directoryMdFilename);
    const stat = await lstat(path).catch((error) => {
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT"
      ) {
        return undefined;
      }
      throw error;
    });
    if (!stat) continue;
    const name = relative(root, path);
    if (!stat.isFile()) throw new Error(`${name} is not a regular file.`);
    const document = parseDirectoryMd(await readFile(path, "utf8"));
    if (document.issues.length) {
      throw new Error(
        document.issues
          .map(({ line, message }) => `${name}:${line}: ${message}`)
          .join("\n"),
      );
    }
    output.push(
      `${name}\n\n${document.render({ role, details: values.details })}`,
    );
  }
  if (!output.length)
    throw new Error(
      `No ${directoryMdFilename} found. Try --ancestors for inherited context.`,
    );
  console.log(output.join("\n\n---\n\n"));
}

try {
  await show();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}

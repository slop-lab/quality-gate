import { posix } from "node:path";
import type { FileSystemProvider } from "@slop-lab/qg-core";
import ts from "typescript";

export const projectConfigName = /^(?:ts|js)config(?:\.[^/]+)?\.json$/;

const projectRoot = "/qg-project";
const virtualPath = (path: string) => posix.resolve(projectRoot, path);
const relativePath = (path: string) => path.slice(projectRoot.length + 1);

interface Entries {
  files: string[];
  directories: string[];
}

// TypeScript's own include/exclude matcher, also used by ts.sys.readDirectory.
// Use its virtual filesystem hook instead of consulting unstaged disk contents.
const { matchFiles } = ts as typeof ts & {
  matchFiles(
    path: string,
    extensions: readonly string[],
    excludes: readonly string[] | undefined,
    includes: readonly string[] | undefined,
    caseSensitive: boolean,
    currentDirectory: string,
    depth: number | undefined,
    entries: (path: string) => Entries,
    realpath: (path: string) => string,
  ): string[];
};

export async function checkedJavaScriptPaths(
  fs: FileSystemProvider,
  ignoredDirectories: string[],
  candidates: ReadonlyMap<string, string>,
): Promise<Set<string>> {
  const checked = new Set<string>();
  const configs = new Set<string>();
  const projects: ts.ParsedCommandLine[] = [];
  const directories = new Map<string, Entries>();
  const files = new Set<string>();
  const pending = ["."];
  for (const dir of pending) {
    const entries: Entries = { files: [], directories: [] };
    directories.set(virtualPath(dir), entries);
    for (const { name, path, type } of await fs.readDirectory(dir)) {
      if (type === "directory" && !ignoredDirectories.includes(name)) {
        pending.push(path);
        entries.directories.push(name);
      } else if (type === "file") {
        entries.files.push(name);
        const absolute = virtualPath(path);
        files.add(absolute);
        if (name === "tsconfig.json" || name === "jsconfig.json")
          configs.add(absolute);
      }
    }
  }
  const content = new Map(
    [...candidates].map(([path, input]) => [virtualPath(path), input]),
  );
  const unread = new Set<string>();
  async function hydrate() {
    const paths = [...unread];
    unread.clear();
    for (let offset = 0; offset < paths.length; offset += 16) {
      await Promise.all(
        paths.slice(offset, offset + 16).map(async (path) => {
          content.set(path, await fs.readFile(relativePath(path)));
        }),
      );
    }
  }
  const host: ts.ParseConfigFileHost = {
    useCaseSensitiveFileNames: true,
    getCurrentDirectory: () => projectRoot,
    fileExists: (path) => files.has(path),
    readFile(path) {
      if (!content.has(path) && files.has(path)) unread.add(path);
      return content.get(path);
    },
    readDirectory: (path, extensions, excludes, includes, depth) =>
      matchFiles(
        path,
        extensions,
        excludes,
        includes,
        true,
        projectRoot,
        depth,
        (name) => directories.get(name) ?? { files: [], directories: [] },
        (name) => name,
      ),
    onUnRecoverableConfigFileDiagnostic: () => undefined,
  };
  for (const config of configs) {
    let project: ts.ParsedCommandLine | undefined;
    // Parsing discovers extends files by synchronous reads. Load only requested
    // files asynchronously from the selected snapshot, then retry the parse.
    if (!content.has(config)) unread.add(config);
    do {
      if (unread.size) await hydrate();
      project = ts.getParsedCommandLineOfConfigFile(config, {}, host);
    } while (unread.size);
    if (!project) continue;
    for (const reference of project.projectReferences ?? []) {
      const target = ts.resolveProjectReferencePath(reference);
      if (files.has(target)) configs.add(target);
    }
    const { allowJs, checkJs, noCheck } = project.options;
    if (!checkJs || allowJs === false || noCheck || project.errors.length)
      continue;
    projects.push(project);
    for (const path of project.fileNames) {
      if (files.has(path)) checked.add(relativePath(path));
    }
  }
  // A JS file omitted from the root list can still enter via an import or
  // triple-slash reference. Build the graph only for unresolved candidates.
  const missing = new Set(
    [...candidates.keys()].filter((path) => !checked.has(path)),
  );
  for (const project of projects) {
    if (!missing.size) break;
    const options = { ...project.options, noLib: true, types: [] };
    const compilerHost: ts.CompilerHost = {
      getCurrentDirectory: host.getCurrentDirectory,
      fileExists: host.fileExists,
      readFile: host.readFile,
      getDefaultLibFileName: () => "lib.d.ts",
      getCanonicalFileName: (path) => path,
      useCaseSensitiveFileNames: () => true,
      getNewLine: () => "\n",
      directoryExists: (path) => directories.has(path),
      getDirectories: (path) => directories.get(path)?.directories ?? [],
      getSourceFile(path, languageVersion) {
        const text = host.readFile(path);
        return text === undefined
          ? undefined
          : ts.createSourceFile(path, text, languageVersion);
      },
      writeFile: () => {
        throw new Error("JavaScript project discovery must not emit files.");
      },
    };
    let program: ts.Program;
    do {
      if (unread.size) await hydrate();
      program = ts.createProgram(project.fileNames, options, compilerHost);
    } while (unread.size);
    for (const source of program.getSourceFiles()) {
      const path = relativePath(source.fileName);
      if (files.has(source.fileName) && missing.delete(path)) checked.add(path);
    }
  }
  return checked;
}

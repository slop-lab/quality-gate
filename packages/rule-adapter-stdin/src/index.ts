import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import { extname, resolve } from "node:path";
import {
  cacheKey,
  type Diagnostic,
  type FileDiscovery,
  type FileSystemProvider,
  type GeneratedArtifactRuleOptions,
  matchesAnyGlob,
  NearbyFileDiscovery,
  NodeFileSystemProvider,
  type ProcessResult,
  type Rule,
  type RuleContext,
} from "@slop-lab/qg-core";

export interface StdinRuleOptions extends GeneratedArtifactRuleOptions {
  /** Override the executable; arguments are passed directly, without a shell. */
  command?: string;
  /** Arguments before the tool's subcommand/flags (for example, a Node entry point). */
  commandArgs?: string[];
  /** Additional tool flags interpreted by the adapter. */
  args?: string[];
  env?: Record<string, string>;
  timeoutMs?: number;
  files?: string[];
  ignoredPaths?: string[];
  ignoredDirectories?: string[];
  cache?: boolean;
  /** Additional files outside the project or excluded directories affecting results. */
  cacheInputs?: string[];
}

export interface StdinRuleDefinition<
  TOptions extends StdinRuleOptions = StdinRuleOptions,
> {
  id: string;
  name: string;
  description: string;
  /** Package and binary resolved in the consuming project, unless command is set. */
  packageName: string;
  binaryName: string;
  /** Executable on PATH when the local package is absent; defaults to binaryName. */
  fallbackCommand?: string;
  files: string[];
  defaultOptions?: Partial<NoInfer<TOptions>>;
  /** Opt in for independent invocations of the default tool during a full working-tree scan. */
  parallelFullScan?(options: TOptions): boolean;
  /** Reject unsafe flags before executable discovery. */
  validateOptions(options: TOptions): void;
  /** Build read-only stdin arguments, including any configured extra flags. */
  args(path: string, options: TOptions): string[];
  /** Select a working directory for tools with nested project configuration. */
  workingDirectory?(
    options: TOptions,
    project: { root: string; relativePath: string; worktree: FileDiscovery },
  ): Promise<string>;
  /** Optional equivalent protocol for multiple real working-tree files. */
  batch?: {
    supports(options: TOptions): boolean;
    args(paths: string[]): string[];
    results(
      paths: string[],
      cwd: string,
      result: ProcessResult,
    ): ProcessResult[] | undefined;
  };
  /** Throw for execution/protocol errors so invalid results never enter the cache. */
  diagnostics(
    path: string,
    options: TOptions,
    input: string,
    result: ProcessResult,
  ): Diagnostic[];
}

const excludedDirectories = [".git", ".local", ".qg", "node_modules", "dist"];

export function createStdinRule<
  TOptions extends StdinRuleOptions = StdinRuleOptions,
>(definition: StdinRuleDefinition<TOptions>): Rule<TOptions> {
  const id = definition.id;
  return {
    metadata: {
      id,
      name: definition.name,
      description: definition.description,
      defaultSeverity: "error",
      defaultEnabled: false,
      ignoreGeneratedArtifacts: true,
      preserveDiagnosticSeverity: true,
      supports: ["changed", "full"],
      scope: "file",
      requires: ["fileContent", "directoryListings", "process", "workingTree"],
      fixable: "none",
      defaultOptions: {
        cache: true,
        timeoutMs: 30_000,
        ...definition.defaultOptions,
      } as TOptions,
    },
    async check(context) {
      const diagnostics: Diagnostic[] = [];
      const invocations = new Map<string, Promise<Invocation>>();
      let fingerprint: Promise<string> | undefined;
      let worktree: NearbyFileDiscovery | undefined;
      const pending = new Map<string, PreparedCheck[]>();
      interface PreparedCheck {
        path: string;
        options: TOptions;
        executable: Invocation;
        cwd: string;
        args: string[];
        input: string;
        key?: string;
      }
      async function checkFile(
        path: string,
        options: TOptions,
      ): Promise<Diagnostic[]> {
        if (!(await context.fs.isFile(path))) return [];
        if (
          options.timeoutMs !== undefined &&
          (!Number.isFinite(options.timeoutMs) || options.timeoutMs <= 0)
        )
          throw new Error(`${id}: timeoutMs must be positive.`);
        definition.validateOptions(options);
        let cwd = context.root;
        if (definition.workingDirectory) {
          worktree ??= new NearbyFileDiscovery(
            new NodeFileSystemProvider(context.root),
          );
          cwd = await definition.workingDirectory(options, {
            root: context.root,
            relativePath: path,
            worktree,
          });
        }
        const signature = JSON.stringify([cwd, options]);
        let invocation = invocations.get(signature);
        if (!invocation) {
          invocation = resolveInvocation(context, definition, options, cwd);
          invocations.set(signature, invocation);
        }
        const executable = await invocation;
        const input = await context.fs.readFile(path);
        const args = [
          ...executable.args,
          ...definition.args(resolve(context.root, path), options),
        ];
        let key: string | undefined;
        if (options.cache !== false) {
          fingerprint ??= projectFingerprint(
            new NodeFileSystemProvider(context.root),
          );
          const extraInputs = await Promise.all(
            (options.cacheInputs ?? []).map(async (name) => {
              const absolute = resolve(context.root, name);
              return [absolute, cacheKey(await readFile(absolute))];
            }),
          );
          key = cacheKey(
            JSON.stringify([
              1,
              id,
              executable,
              cwd,
              args,
              options,
              process.version,
              process.env,
              await fingerprint,
              extraInputs,
              input,
            ]),
          );
        }
        const cached = key
          ? await context.cache.get<{ key: string; result: ProcessResult }>(
              path,
            )
          : undefined;
        if (cached && cached.key === key)
          return definition.diagnostics(path, options, input, cached.result);
        const prepared = { path, options, cwd, executable, args, input, key };
        if (
          definition.batch?.supports(options) &&
          context.mode === "full" &&
          !context.staged &&
          context.fs instanceof NodeFileSystemProvider &&
          !options.command &&
          !options.commandArgs?.length &&
          !/[\r\n]/.test(path)
        ) {
          const group = pending.get(signature) ?? [];
          group.push(prepared);
          pending.set(signature, group);
          return [];
        }
        return checkPrepared(prepared);
      }

      async function checkPrepared(
        check: PreparedCheck,
        batched?: ProcessResult,
      ) {
        const { path, options, cwd, executable, args, input, key } = check;
        const result =
          batched ??
          (await context.process.exec({
            command: executable.command,
            args,
            cwd,
            env: options.env,
            timeoutMs: options.timeoutMs,
            input,
          }));
        const found = definition.diagnostics(path, options, input, result);
        if (key) await context.cache.set(path, { key, result });
        return found;
      }

      async function checkBatch(
        group: PreparedCheck[],
        protocol: NonNullable<typeof definition.batch>,
      ) {
        const [first] = group;
        if (!first) return;
        let results: ProcessResult[] | undefined;
        if (group.length > 1) {
          const paths = group.map(({ path }) => resolve(context.root, path));
          const result = await context.process.exec({
            command: first.executable.command,
            args: [...first.executable.args, ...protocol.args(paths)],
            cwd: first.cwd,
            env: first.options.env,
            timeoutMs: first.options.timeoutMs,
          });
          results = protocol.results(paths, first.cwd, result);
        }
        for (const [index, check] of group.entries()) {
          diagnostics.push(...(await checkPrepared(check, results?.[index])));
        }
      }

      const limit =
        definition.parallelFullScan &&
        context.mode === "full" &&
        !context.staged
          ? Math.min(4, availableParallelism())
          : 1;
      const batch: { path: string; options: TOptions }[] = [];
      async function flush() {
        // Wait for every started check, then report results (or the first error)
        // in path order rather than tool completion order.
        const results = await Promise.allSettled(
          batch.map(({ path, options }) => checkFile(path, options)),
        );
        batch.length = 0;
        for (const result of results) {
          if (result.status === "rejected") throw result.reason;
          diagnostics.push(...result.value);
        }
      }
      for (const path of await candidates(context)) {
        const { enabled, options } = context.resolveConfig(path);
        if (!enabled || !selected(path, definition.files, options)) continue;
        if (
          limit > 1 &&
          !options.command &&
          !options.commandArgs?.length &&
          definition.parallelFullScan?.(options)
        ) {
          batch.push({ path, options });
          if (batch.length === limit) await flush();
        } else {
          if (batch.length) await flush();
          diagnostics.push(...(await checkFile(path, options)));
        }
      }
      if (batch.length) await flush();
      if (definition.batch) {
        // Bound argv across platforms, accounting for quoting and the absolute root.
        for (const group of pending.values()) {
          let chunk: PreparedCheck[] = [];
          let bytes = 0;
          for (const check of group) {
            const size =
              2 * Buffer.byteLength(resolve(context.root, check.path)) + 4;
            if (bytes + size > 24_000 && chunk.length) {
              await checkBatch(chunk, definition.batch);
              chunk = [];
              bytes = 0;
            }
            chunk.push(check);
            bytes += size;
          }
          await checkBatch(chunk, definition.batch);
        }
        diagnostics.sort((left, right) =>
          (left.path ?? "") < (right.path ?? "")
            ? -1
            : (left.path ?? "") > (right.path ?? "")
              ? 1
              : 0,
        );
      }
      return diagnostics;
    },
  };
}

interface Invocation {
  command: string;
  args: string[];
  version: string;
}

async function resolveInvocation<TOptions extends StdinRuleOptions>(
  context: RuleContext<TOptions>,
  definition: StdinRuleDefinition<TOptions>,
  options: TOptions,
  cwd: string,
): Promise<Invocation> {
  let command = options.command;
  let args = options.commandArgs ?? [];
  if (!command) {
    const packageName = definition.packageName;
    let manifestPath: string | undefined;
    try {
      manifestPath = createRequire(resolve(cwd, "package.json")).resolve(
        `${packageName}/package.json`,
      );
    } catch (error) {
      if (
        !(
          error instanceof Error &&
          "code" in error &&
          error.code === "MODULE_NOT_FOUND"
        )
      )
        throw error;
    }
    if (manifestPath) {
      const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as {
        bin: string | Record<string, string>;
      };
      const bin =
        typeof manifest.bin === "string"
          ? manifest.bin
          : manifest.bin[definition.binaryName];
      if (!bin)
        throw new Error(
          `${packageName} does not provide a ${definition.binaryName} executable.`,
        );
      command = process.execPath;
      args = [resolve(manifestPath, "..", bin), ...args];
    } else command = definition.fallbackCommand ?? definition.binaryName;
  }
  if ([".cmd", ".bat"].includes(extname(command).toLowerCase()))
    throw new Error(
      `${definition.id}: use a native executable or Node with a JS entry point instead of a batch file.`,
    );
  try {
    const result = await context.process.exec({
      command,
      args: [...args, "--version"],
      cwd,
      env: options.env,
      timeoutMs: options.timeoutMs,
    });
    if (result.exitCode !== 0)
      throw new Error(
        result.stderr || result.stdout || `exit ${result.exitCode}`,
      );
    return { command, args, version: result.stdout.trim() };
  } catch (error) {
    throw new Error(
      `${definition.id}: cannot run ${command}. Install ${definition.packageName} locally or configure command and commandArgs. ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}

function selected(
  path: string,
  files: string[],
  options: StdinRuleOptions,
): boolean {
  return (
    matchesAnyGlob(path, options.files ?? files) &&
    !matchesAnyGlob(path, options.ignoredPaths ?? []) &&
    !path
      .split("/")
      .some((part) =>
        (options.ignoredDirectories ?? excludedDirectories).includes(part),
      )
  );
}

async function candidates(
  context: RuleContext<StdinRuleOptions>,
): Promise<string[]> {
  if (context.mode === "changed")
    return [
      ...new Set(
        context.changes
          .filter((change) => change.status !== "deleted")
          .map((change) => change.path),
      ),
    ].sort();
  return walk(
    context.fs,
    context.options.ignoredDirectories ?? excludedDirectories,
  );
}

async function walk(
  fs: FileSystemProvider,
  ignored: string[],
): Promise<string[]> {
  const paths: string[] = [];
  const pending = ["."];
  while (pending.length) {
    const directory = pending.shift();
    if (!directory) continue;
    for (const entry of await fs.readDirectory(directory)) {
      if (entry.type === "directory" && !ignored.includes(entry.name))
        pending.push(entry.path);
      else if (entry.type === "file") paths.push(entry.path);
    }
  }
  return paths.sort();
}

async function projectFingerprint(fs: FileSystemProvider): Promise<string> {
  const hash = createHash("sha256");
  for (const path of await walk(fs, excludedDirectories)) {
    hash.update(JSON.stringify([path, cacheKey(await fs.readFileBytes(path))]));
  }
  return hash.digest("hex");
}

export function validateStdinArgs(id: string, args: string[]): void {
  for (const arg of args) {
    if (
      /^--(?:write|fix(?:-.*)?|cache(?:-.*)?|output-file|reporter|stdin(?:-.*)?|check|list-different|watch)(?:=|$)/.test(
        arg,
      ) ||
      ["-w", "-l", "-o", "-f", "--format", "--"].includes(arg)
    )
      throw new Error(
        `${id}: argument ${arg} conflicts with the read-only stdin protocol.`,
      );
  }
}

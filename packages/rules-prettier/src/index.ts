import { resolve } from "node:path";
import type { Diagnostic, ProcessResult } from "@slop-lab/qg-core";
import {
  createStdinRule,
  type StdinRuleOptions,
  validateStdinArgs,
} from "@slop-lab/qg-rule-adapter-stdin";
export interface PrettierOptions extends StdinRuleOptions {}

export const prettierRule = createStdinRule<PrettierOptions>({
  id: "external/prettier",
  name: "External prettier check",
  description:
    "Checks snapshot contents using the project's prettier installation. Explicit opt-in required.",
  packageName: "prettier",
  binaryName: "prettier",
  files: [
    "**/*.js",
    "**/*.jsx",
    "**/*.mjs",
    "**/*.cjs",
    "**/*.ts",
    "**/*.tsx",
    "**/*.json",
    "**/*.jsonc",
    "**/*.css",
    "**/*.scss",
    "**/*.html",
    "**/*.vue",
    "**/*.yaml",
    "**/*.yml",
    "**/*.md",
    "**/*.mdx",
  ],
  parallelFullScan: () => true,
  batch: {
    // Custom flags keep the original stdin protocol; some change CLI output.
    supports: (options) => !options.args?.length,
    args: (paths) => ["--list-different", "--", ...paths],
    results(paths, cwd, result) {
      if (![0, 1].includes(result.exitCode))
        throw new Error(
          `external/prettier batch failed (exit ${result.exitCode}): ${result.stderr || result.stdout}`,
        );
      const output = result.stdout.split(/\r?\n/).filter(Boolean);
      const differences = new Map(
        output.map((path) => [resolve(cwd, path), path]),
      );
      const expected = new Set(paths);
      // A plugin may print other output; do not misattribute a diagnostic.
      if (
        output.length !== differences.size ||
        (result.exitCode === 1) !== output.length > 0 ||
        [...differences.keys()].some((path) => !expected.has(path))
      )
        return undefined;
      return paths.map((path) => ({
        exitCode: differences.has(path) ? 1 : 0,
        stdout: differences.get(path) ?? "",
        stderr: result.stderr,
      }));
    },
  },
  validateOptions(options) {
    validateStdinArgs("external/prettier", options.args ?? []);
  },
  args: (path, options) => [
    ...(options.args ?? []),
    "--check",
    "--stdin-filepath",
    path,
  ],
  diagnostics: diagnosticsFor,
});

export const rules = [prettierRule];

function diagnosticsFor(
  path: string,
  _options: PrettierOptions,
  _input: string,
  result: ProcessResult,
): Diagnostic[] {
  const id = "external/prettier";
  const diagnostic = (message: string): Diagnostic => ({
    ruleId: id,
    severity: "error",
    message,
    path,
    scope: "file",
    metadata: {
      tool: "prettier",
      stderr: result.stderr,
      stdout: result.stdout,
    },
  });
  if (![0, 1].includes(result.exitCode))
    throw new Error(
      `${id} failed for ${path} (exit ${result.exitCode}): ${result.stderr || result.stdout}`,
    );
  if (result.exitCode === 0) return [];
  return [diagnostic("Prettier formatting differs from the checked contents.")];
}

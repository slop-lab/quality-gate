import { readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative } from "node:path";
import {
  alternateRootConfigNames,
  GitWorkingTreeFileSystemProvider,
  localConfigNames,
  type QualityGateConfig,
  type QualityGateOverride,
  type RuleConfig,
} from "@slop-lab/qg-core";
import { parse } from "yaml";
import { normalizeChecks } from "./check-config.js";
import { requireObject, requireStrings } from "./config-values.js";

const ignoredDirectories = new Set([".git", ".qg", "dist", "node_modules"]);

export async function loadConfig(
  root: string,
  requestedPath?: string,
): Promise<QualityGateConfig | undefined> {
  const rootConfigPath = requestedPath
    ? isAbsolute(requestedPath)
      ? requestedPath
      : join(root, requestedPath)
    : await findRootConfig(root);
  const configPaths = await findLocalConfigs(root);
  const nestedPaths = configPaths
    .filter(
      (path) =>
        path !== rootConfigPath &&
        normalizePath(relative(root, dirname(path))) !== "",
    )
    .sort(
      (left, right) =>
        pathDepth(root, left) - pathDepth(root, right) ||
        left.localeCompare(right),
    );

  let result = rootConfigPath
    ? await readConfig(
        rootConfigPath,
        relative(root, rootConfigPath) || rootConfigPath,
      )
    : undefined;

  for (const path of nestedPaths) {
    const directory = normalizePath(relative(root, dirname(path)));
    const nested = await readConfig(path, relative(root, path));
    if (nested.ruleModules)
      throw new Error(
        `${relative(root, path)}: ruleModules is only allowed in the root config`,
      );
    if (nested.presets)
      throw new Error(
        `${relative(root, path)}: presets is only allowed in the root config`,
      );
    if (nested.scan) {
      throw new Error(
        `${relative(root, path)}: scan is only allowed in the root config`,
      );
    }
    if (nested.checks)
      throw new Error(
        `${relative(root, path)}: checks is only allowed in the root config`,
      );
    if (nested.hooks)
      throw new Error(
        `${relative(root, path)}: hooks is only allowed in the root config`,
      );
    if (nested.artifacts)
      throw new Error(
        `${relative(root, path)}: artifacts is only allowed in the root config`,
      );
    result ??= {};
    result.overrides ??= [];
    if (nested.rules) {
      result.overrides.push({
        files: [`${directory}/**`],
        optionsDirectory: directory,
        rules: nested.rules,
      });
    }
    result.overrides.push(
      ...(nested.overrides ?? []).map((override) => ({
        ...override,
        optionsDirectory: directory,
        ...(override.directory !== undefined || override.scope !== undefined
          ? {
              directory: normalizePath(
                join(directory, override.directory ?? "."),
              ),
            }
          : {
              files: (override.files ?? ["**"]).map((pattern) =>
                prefixGlob(directory, pattern),
              ),
            }),
        ...(override.excludedFiles &&
        override.directory === undefined &&
        override.scope === undefined
          ? {
              excludedFiles: override.excludedFiles.map((pattern) =>
                prefixGlob(directory, pattern),
              ),
            }
          : {}),
      })),
    );
  }
  return result;
}

async function findRootConfig(root: string): Promise<string | undefined> {
  for (const name of [...localConfigNames, ...alternateRootConfigNames]) {
    const path = join(root, name);
    try {
      await readFile(path);
      return path;
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
  }
  return undefined;
}

async function findLocalConfigs(root: string): Promise<string[]> {
  const fs = new GitWorkingTreeFileSystemProvider(root);
  const found: string[] = [];
  const pending = ["."];
  while (pending.length > 0) {
    const directory = pending.shift();
    if (!directory) continue;
    for (const entry of await fs.readDirectory(directory)) {
      if (entry.type === "directory" && !ignoredDirectories.has(entry.name)) {
        pending.push(entry.path);
      } else if (
        entry.type === "file" &&
        localConfigNames.includes(entry.name)
      ) {
        found.push(join(root, entry.path));
      }
    }
  }
  return found;
}

async function readConfig(
  path: string,
  label: string,
): Promise<QualityGateConfig> {
  try {
    return normalizeConfig(
      parse(await readFile(path, "utf8")) as unknown,
      label,
    );
  } catch (error) {
    throw new Error(
      `Failed to load ${label}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function prefixGlob(directory: string, pattern: string): string {
  const normalized = pattern.replace(/^\.\//, "").replace(/^\//, "");
  return normalized === "**" ? `${directory}/**` : `${directory}/${normalized}`;
}

function pathDepth(root: string, path: string): number {
  return normalizePath(relative(root, path)).split("/").length;
}

function normalizePath(path: string): string {
  return path.replaceAll("\\", "/");
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

function normalizeConfig(value: unknown, path: string): QualityGateConfig {
  const object = requireObject(value, `${path} root`);
  const config: QualityGateConfig = {};
  if (object.presets !== undefined) {
    const presets = requireStrings(object.presets, "presets");
    if (
      presets.some(
        (preset) =>
          preset !== "js" &&
          preset !== "js-directives" &&
          preset !== "js-test-fixtures",
      )
    )
      throw new Error(
        "presets may only contain js, js-directives, or js-test-fixtures",
      );
    config.presets = presets as ("js" | "js-directives" | "js-test-fixtures")[];
  }
  if (object.ruleModules !== undefined) {
    config.ruleModules = requireStrings(object.ruleModules, "ruleModules");
    const empty = config.ruleModules.findIndex(
      (specifier) => !specifier.trim(),
    );
    if (empty !== -1)
      throw new Error(
        `ruleModules[${empty}] must be a non-empty module specifier`,
      );
  }
  if (object.checks !== undefined) {
    config.checks = normalizeChecks(object.checks, "checks");
  }
  if (object.hooks !== undefined) {
    const hooks = requireObject(object.hooks, "hooks");
    const preCommit =
      hooks.preCommit === undefined
        ? {}
        : requireObject(hooks.preCommit, "hooks.preCommit");
    if (
      preCommit.installation !== undefined &&
      !["check", "auto", "off"].includes(preCommit.installation as string)
    )
      throw new Error(
        "hooks.preCommit.installation must be check, auto, or off",
      );
    config.hooks = {
      preCommit: {
        ...(preCommit.installation === undefined
          ? {}
          : {
              installation: preCommit.installation as "check" | "auto" | "off",
            }),
        checks: normalizeChecks(
          preCommit.checks === undefined ? [] : preCommit.checks,
          "hooks.preCommit.checks",
        ),
      },
    };
  }
  if (object.artifacts !== undefined) {
    const artifacts = requireObject(object.artifacts, "artifacts");
    const generated =
      artifacts.generated === undefined
        ? undefined
        : requireObject(artifacts.generated, "artifacts.generated");
    if (
      generated?.defaults !== undefined &&
      typeof generated.defaults !== "boolean"
    )
      throw new Error("artifacts.generated.defaults must be a boolean");
    const presets =
      generated?.presets === undefined
        ? undefined
        : requireStrings(generated.presets, "artifacts.generated.presets");
    if (presets?.some((preset) => preset !== "build"))
      throw new Error("artifacts.generated.presets may only contain build");
    config.artifacts =
      generated === undefined
        ? {}
        : {
            generated: {
              ...(generated.defaults === undefined
                ? {}
                : { defaults: generated.defaults as boolean }),
              ...(presets === undefined
                ? {}
                : { presets: presets as "build"[] }),
              ...(generated.include === undefined
                ? {}
                : {
                    include: requireStrings(
                      generated.include,
                      "artifacts.generated.include",
                    ),
                  }),
              ...(generated.exclude === undefined
                ? {}
                : {
                    exclude: requireStrings(
                      generated.exclude,
                      "artifacts.generated.exclude",
                    ),
                  }),
            },
          };
  }
  if (object.scan !== undefined) {
    config.scan = requireObject(
      object.scan,
      "scan",
    ) as QualityGateConfig["scan"];
  }
  if (object.rules !== undefined) {
    config.rules = normalizeRules(object.rules, "rules");
  }
  if (object.overrides !== undefined) {
    if (!Array.isArray(object.overrides))
      throw new Error("overrides must be an array");
    config.overrides = object.overrides.map(normalizeOverride);
  }
  return config;
}

function normalizeOverride(value: unknown, index: number): QualityGateOverride {
  const object = requireObject(value, `overrides[${index}]`);
  if (
    object.files === undefined &&
    object.directory === undefined &&
    object.scope === undefined
  )
    throw new Error(`overrides[${index}] requires files, directory, or scope`);
  if (
    object.directory !== undefined &&
    (typeof object.directory !== "string" ||
      object.directory.startsWith("/") ||
      /[\\:\0]/.test(object.directory) ||
      object.directory.split("/").includes(".."))
  )
    throw new Error(
      `overrides[${index}].directory must be a project-relative path using '/'`,
    );
  if (
    object.scope !== undefined &&
    object.scope !== "self" &&
    object.scope !== "subtree"
  )
    throw new Error(`overrides[${index}].scope must be self or subtree`);
  return {
    ...(object.files === undefined
      ? {}
      : { files: requireStrings(object.files, `overrides[${index}].files`) }),
    ...(object.directory === undefined
      ? {}
      : { directory: object.directory as string }),
    ...(object.scope === undefined
      ? {}
      : { scope: object.scope as "self" | "subtree" }),
    ...(object.excludedFiles === undefined
      ? {}
      : {
          excludedFiles: requireStrings(
            object.excludedFiles,
            `overrides[${index}].excludedFiles`,
          ),
        }),
    rules: normalizeRules(object.rules, `overrides[${index}].rules`),
  };
}

function normalizeRules(
  value: unknown,
  label: string,
): Record<string, RuleConfig> {
  const rules = requireObject(value, label);
  return Object.fromEntries(
    Object.entries(rules).map(([id, setting]) => [
      id,
      normalizeRule(setting, `${label}.${id}`),
    ]),
  );
}

function normalizeRule(value: unknown, label: string): RuleConfig {
  if (typeof value === "string" || Array.isArray(value))
    return value as RuleConfig;
  const object = requireObject(value, label);
  const severity = object.severity ?? "error";
  if (!isSeverity(severity)) throw new Error(`${label}.severity is invalid`);
  if (object.message !== undefined && typeof object.message !== "string")
    throw new Error(`${label}.message must be a string`);
  return {
    severity,
    ...(object.options === undefined
      ? {}
      : { options: requireObject(object.options, `${label}.options`) }),
    ...(object.message === undefined
      ? {}
      : { message: object.message as string }),
  };
}

function isSeverity(
  value: unknown,
): value is "off" | "info" | "warning" | "error" {
  return (
    value === "off" ||
    value === "info" ||
    value === "warning" ||
    value === "error"
  );
}

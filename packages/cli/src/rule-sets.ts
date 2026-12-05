import { createRequire, registerHooks } from "node:module";
import { isAbsolute, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  createRulesFromProvider,
  isRuleMetadata,
  isRuleProvider,
  type QualityGateConfig,
  type Rule,
} from "@slop-lab/qg-core";
import {
  createDirectoryMdPolicyRule,
  directoryMdPolicyRule,
  recommendedRules,
} from "@slop-lab/qg-rules-recommended";

const optionalPresets = {
  js: { packageName: "@slop-lab/qg-rules-js", exportName: "jsRules" },
  "js-directives": {
    packageName: "@slop-lab/qg-rules-js",
    exportName: "jsDirectiveRules",
  },
  "js-test-fixtures": {
    packageName: "@slop-lab/qg-rules-js",
    exportName: "jsTestFixtureRules",
  },
};

export async function loadRules(
  root: string,
  config?: QualityGateConfig,
): Promise<Rule[]> {
  const rules: Rule[] = [];
  const sources = new Map<string, string>();
  function addRule(rule: Rule, source: string): void {
    const id = rule.metadata.id;
    const previous = sources.get(id);
    if (previous)
      throw new Error(`Duplicate rule ID: ${id} (${previous} and ${source})`);
    sources.set(id, source);
    rules.push(rule);
  }
  for (const rule of recommendedRules) addRule(rule, "recommended rules");
  const presetRules = new Set<Rule>();
  for (const preset of new Set(config?.presets ?? [])) {
    const definition = optionalPresets[preset];
    let entry: string;
    try {
      entry = resolveProjectPackage(root, definition.packageName);
    } catch (error) {
      throw new Error(
        `Preset ${preset} requires ${definition.packageName} in the project. Install it with npm install --save-dev ${definition.packageName}.`,
        { cause: error },
      );
    }
    const loaded = await import(entry);
    const extra = loaded[definition.exportName] as Rule[];
    if (
      !Array.isArray(extra) ||
      extra.some(
        (rule) =>
          typeof rule?.check !== "function" ||
          typeof rule.metadata?.id !== "string",
      )
    )
      throw new Error(
        `${definition.packageName} must export ${definition.exportName} as a rule array.`,
      );
    for (const rule of extra) {
      if (!presetRules.has(rule)) {
        addRule(rule, `preset ${preset}`);
        presetRules.add(rule);
      }
    }
  }
  const inventoryExclusions: string[] = [];
  for (const specifier of new Set(config?.ruleModules ?? [])) {
    const source = `rule module ${JSON.stringify(specifier)}`;
    const { rules: extra, directoryMdExcludedPaths } = await loadRuleModule(
      root,
      specifier,
    );
    for (const rule of extra) addRule(rule, source);
    inventoryExclusions.push(...directoryMdExcludedPaths);
  }
  if (inventoryExclusions.length) {
    const index = rules.indexOf(directoryMdPolicyRule);
    rules[index] = createDirectoryMdPolicyRule(inventoryExclusions);
  }
  for (const settings of [
    config?.rules,
    ...(config?.overrides?.map((override) => override.rules) ?? []),
  ]) {
    for (const [id, setting] of Object.entries(settings ?? {})) {
      const severity =
        typeof setting === "string"
          ? setting
          : Array.isArray(setting)
            ? setting[0]
            : setting.severity;
      if (severity !== "off" && !sources.has(id))
        throw new Error(
          `Rule ${id} is not loaded. Select its preset in the root .qg.yaml (presets: [js], [js-directives], or [js-test-fixtures]) and install the corresponding rule package, or add its module to ruleModules.`,
        );
    }
  }
  return rules;
}

async function loadRuleModule(
  root: string,
  specifier: string,
): Promise<{ rules: readonly Rule[]; directoryMdExcludedPaths: string[] }> {
  const label = JSON.stringify(specifier);
  let entry: string;
  if (specifier.startsWith(".") || isAbsolute(specifier)) {
    entry = pathToFileURL(resolve(root, specifier)).href;
  } else {
    if (specifier.includes(":") || specifier.startsWith("#"))
      throw new Error(
        `Invalid rule module ${label}: use an installed package name or a local file path, not a URL or package import alias.`,
      );
    try {
      entry = resolveProjectPackage(root, specifier);
    } catch (error) {
      throw new Error(
        `Cannot resolve rule module ${label} from the project root. Install the package in the project and check its exports: ${errorMessage(error)}`,
        { cause: error },
      );
    }
  }

  let loaded: Record<string, unknown>;
  try {
    loaded = await import(entry);
  } catch (error) {
    throw new Error(
      `Cannot load rule module ${label}: ${errorMessage(error)}`,
      { cause: error },
    );
  }

  const exclusions = loaded.directoryMdExcludedPaths;
  if (exclusions !== undefined && !isGlobArray(exclusions)) {
    throw new Error(
      `Invalid directoryMdExcludedPaths export in ${label}: expected an array of non-empty glob strings.`,
    );
  }
  const directoryMdExcludedPaths = exclusions ?? [];

  const exportName =
    loaded.rules != null
      ? "rules"
      : loaded.ruleProvider != null
        ? "ruleProvider"
        : "default";
  const extra = loaded[exportName];
  if (extra === undefined && exclusions !== undefined)
    return { rules: [], directoryMdExcludedPaths };
  if (isRuleProvider(extra)) {
    try {
      return {
        rules: await createRulesFromProvider(extra),
        directoryMdExcludedPaths,
      };
    } catch (error) {
      throw new Error(
        `Invalid rule provider in ${label} (export ${exportName}): ${errorMessage(error)}`,
        { cause: error },
      );
    }
  }
  if (!Array.isArray(extra))
    throw new Error(
      `Rule module ${label} must export a rules array or a rule provider implementing getRules() and execute(); invalid ${exportName} export.`,
    );
  const invalid = extra.findIndex((rule) => !isRule(rule));
  if (invalid !== -1)
    throw new Error(
      `Invalid rule in module ${label}: ${exportName}[${invalid}] must have valid rule metadata and a check function.`,
    );
  return { rules: extra, directoryMdExcludedPaths };
}

function isGlobArray(value: unknown): value is string[] {
  if (!Array.isArray(value)) return false;
  for (const glob of value)
    if (typeof glob !== "string" || !glob.trim()) return false;
  return true;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function resolveProjectPackage(root: string, specifier: string): string {
  const parent = pathToFileURL(resolve(root, "package.json"));
  // Use the project as the parent for this synchronous resolution only.
  const hooks = registerHooks({
    resolve(request, context, nextResolve) {
      return nextResolve(
        request,
        request === specifier && context.parentURL === import.meta.url
          ? { ...context, parentURL: parent.href }
          : context,
      );
    },
  });
  try {
    return import.meta.resolve(specifier);
  } catch (error) {
    if (
      !(error instanceof Error && "code" in error) ||
      (error.code !== "ERR_PACKAGE_PATH_NOT_EXPORTED" &&
        error.code !== "ERR_MODULE_NOT_FOUND" &&
        error.code !== "ERR_PACKAGE_IMPORT_NOT_DEFINED")
    ) {
      throw error;
    }
  } finally {
    hooks.deregister();
  }
  return pathToFileURL(createRequire(parent).resolve(specifier)).href;
}

function isRule(value: unknown): value is Rule {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as Rule).check === "function" &&
    isRuleMetadata((value as Rule).metadata)
  );
}

import { posix } from "node:path";
import type {
  DiagnosticSeverity,
  GeneratedArtifacts,
  QualityGateConfig,
  QualityGateOverride,
  ResolvedRuleConfig,
  Rule,
  RuleConfig,
} from "./types.js";

export const localConfigNames: readonly string[] = [".qg.yaml", ".qg.yml"];
export const alternateRootConfigNames: readonly string[] = [
  "qg.config.yaml",
  "qg.config.yml",
];

type Resolved<TOptions> = ResolvedRuleConfig<TOptions> & {
  optionDirectories?: Map<string, string>;
};

export function resolveRuleConfig<TOptions>(
  config: QualityGateConfig | undefined,
  rule: Rule<TOptions>,
  path?: string,
  artifacts?: GeneratedArtifacts,
  kind: "file" | "directory" = "file",
): ResolvedRuleConfig<TOptions> {
  let resolved = mergeRuleConfig(
    {
      enabled: rule.metadata.defaultEnabled !== false,
      severity:
        rule.metadata.defaultEnabled === false
          ? "error"
          : rule.metadata.defaultSeverity,
      options: rule.metadata.defaultOptions as TOptions,
    },
    config?.rules?.[rule.metadata.id] as RuleConfig<TOptions> | undefined,
  );

  if (path) {
    for (const override of config?.overrides ?? []) {
      if (matchesOverride(path, override, kind)) {
        resolved = mergeRuleConfig(
          resolved,
          override.rules[rule.metadata.id] as RuleConfig<TOptions> | undefined,
          override.optionsDirectory,
        );
      }
    }
  }

  if (
    path &&
    artifacts &&
    rule.metadata.ignoreGeneratedArtifacts &&
    artifacts.isGenerated(path) &&
    !(isObject(resolved.options) && resolved.options.includeGenerated === true)
  )
    return { ...resolved, enabled: false };
  return resolved;
}

function matchesOverride(
  path: string,
  override: QualityGateOverride,
  kind: "file" | "directory",
): boolean {
  let candidate = path;
  if (override.directory !== undefined || override.scope !== undefined) {
    const directory = override.directory ?? ".";
    if (
      typeof directory !== "string" ||
      posix.isAbsolute(directory) ||
      /[\\:\0]/.test(directory) ||
      directory.split("/").includes("..")
    )
      throw new Error(
        "Override directory must be a project-relative path using '/'.",
      );
    if (
      override.scope !== undefined &&
      !["self", "subtree"].includes(override.scope)
    )
      throw new Error("Override scope must be self or subtree.");
    const relative = posix.relative(directory || ".", path);
    if (relative === ".." || relative.startsWith("../")) return false;
    if (relative === "" && kind === "file") return false;
    if (
      override.scope === "self" &&
      (kind === "directory"
        ? relative !== ""
        : relative === "" || posix.dirname(relative) !== ".")
    )
      return false;
    candidate = relative || ".";
  }
  const matches = (patterns: string[]) =>
    matchesAnyGlob(candidate, patterns) ||
    (kind === "directory" &&
      matchesAnyGlob(candidate === "." ? "" : `${candidate}/`, patterns));
  return (
    matches(override.files ?? ["**"]) && !matches(override.excludedFiles ?? [])
  );
}

function mergeRuleConfig<TOptions>(
  base: Resolved<TOptions>,
  value: RuleConfig<TOptions> | undefined,
  directory?: string,
): Resolved<TOptions> {
  if (value === undefined) return base;

  const setting = Array.isArray(value)
    ? { severity: value[0], options: value[1] }
    : typeof value === "string"
      ? { severity: value }
      : value;
  const nextSeverity = setting.severity ?? "error";
  const nextMessage = setting.message ?? base.message;
  const nextOptions = setting.options;
  let optionDirectories = base.optionDirectories;
  if (isObject(nextOptions)) {
    if (directory && directory !== ".") {
      optionDirectories ??= new Map();
      for (const key of Object.keys(nextOptions)) {
        optionDirectories.set(key, directory);
      }
    } else if (optionDirectories) {
      for (const key of Object.keys(nextOptions)) optionDirectories.delete(key);
    }
  } else if (nextOptions != null) {
    optionDirectories = undefined;
  }
  return {
    enabled: nextSeverity !== "off",
    severity: severityValue(nextSeverity),
    options: mergeOptions(base.options, nextOptions),
    ...(optionDirectories?.size ? { optionDirectories } : {}),
    ...(nextMessage === undefined ? {} : { message: nextMessage }),
  };
}

function mergeOptions<TOptions>(
  base: TOptions,
  next: TOptions | undefined,
): TOptions {
  if (isObject(base) && isObject(next)) {
    return { ...base, ...next } as TOptions;
  }
  return next ?? base;
}

function severityValue(value: DiagnosticSeverity | "off"): DiagnosticSeverity {
  return value === "off" ? "error" : value;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function matchesAnyGlob(path: string, patterns: string[]): boolean {
  return patterns.some((pattern) => globToRegExp(pattern).test(path));
}

export function globToRegExp(glob: string): RegExp {
  return new RegExp(`^${globSource(glob)}(?![\\s\\S])`, "s");
}

function globSource(glob: string): string {
  let source = "";
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index];
    if (char === "*") {
      if (glob[index + 1] === "*") {
        index += 1;
        if (glob[index + 1] === "/") {
          index += 1;
          source += "(?:.*/)?";
        } else {
          source += ".*";
        }
      } else {
        source += "[^/]*";
      }
    } else if (char === "?") {
      source += "[^/]";
    } else if (char === "{") {
      const group = globAlternatives(glob, index);
      if (!group) source += "\\{";
      else {
        source += `(?:${group.parts.map(globSource).join("|")})`;
        index = group.end;
      }
    } else {
      source += char.replace(/[|\\{}()[\]^$+?.]/g, "\\$&");
    }
  }
  return source;
}

function globAlternatives(glob: string, start: number) {
  const parts: string[] = [];
  let offset = start + 1;
  let depth = 0;
  for (let index = offset; index < glob.length; index++) {
    const char = glob[index];
    if (char === "{") depth++;
    else if (char === "}" && depth-- === 0) {
      if (!parts.length) return undefined;
      parts.push(glob.slice(offset, index));
      return { parts, end: index };
    } else if (char === "," && depth === 0) {
      parts.push(glob.slice(offset, index));
      offset = index + 1;
    }
  }
  return undefined;
}

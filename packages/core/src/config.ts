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

export function resolveRuleConfig<TOptions>(
  config: QualityGateConfig | undefined,
  rule: Rule<TOptions>,
  path?: string,
  artifacts?: GeneratedArtifacts,
  kind: "file" | "directory" = "file",
): ResolvedRuleConfig<TOptions> {
  let resolved = mergeRuleConfig(
    rule.metadata.defaultEnabled === false
      ? "off"
      : rule.metadata.defaultSeverity,
    rule.metadata.defaultOptions as TOptions,
    config?.rules?.[rule.metadata.id] as RuleConfig<TOptions> | undefined,
  );

  if (path) {
    for (const override of config?.overrides ?? []) {
      if (matchesOverride(path, override, kind)) {
        resolved = mergeRuleConfig(
          resolved.enabled ? resolved.severity : "off",
          resolved.options,
          override.rules[rule.metadata.id] as RuleConfig<TOptions> | undefined,
          resolved.message,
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
  severity: DiagnosticSeverity | "off",
  options: TOptions,
  value: RuleConfig<TOptions> | undefined,
  message?: string,
): ResolvedRuleConfig<TOptions> {
  if (value === undefined) {
    return {
      enabled: severity !== "off",
      severity: severityValue(severity),
      options,
      ...(message === undefined ? {} : { message }),
    };
  }

  const setting = Array.isArray(value)
    ? { severity: value[0], options: value[1] }
    : typeof value === "string"
      ? { severity: value }
      : value;
  const nextSeverity = setting.severity ?? "error";
  const nextMessage = setting.message ?? message;
  return {
    enabled: nextSeverity !== "off",
    severity: severityValue(nextSeverity),
    options: mergeOptions(options, setting.options),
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

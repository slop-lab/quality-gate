export type ScanMode = "changed" | "full";

export type ChangeStatus =
  | "added"
  | "modified"
  | "deleted"
  | "renamed"
  | "copied"
  | "type_changed"
  | "mode_changed"
  | "unmerged"
  | "unknown";

export interface ChangeEntry {
  status: ChangeStatus;
  path: string;
  oldPath?: string;
  mode?: string;
  similarity?: number;
}

export interface ChangedProviderOptions {
  root: string;
  base?: string;
  head?: string;
  staged?: boolean;
  workingTree?: boolean;
}

export interface ChangedProvider {
  getChanged(options: ChangedProviderOptions): Promise<ChangeEntry[]>;
}

export interface FileSystemProvider {
  exists(path: string): Promise<boolean>;
  isFile(path: string): Promise<boolean>;
  isDirectory(path: string): Promise<boolean>;
  readDirectory(path: string): Promise<DirectoryEntry[]>;
  readFile(path: string): Promise<string>;
  readFileBytes(path: string): Promise<Uint8Array>;
}

export interface ProcessProvider {
  exec(options: ProcessExecOptions): Promise<ProcessResult>;
}

export interface ProcessExecOptions {
  command: string;
  args: string[];
  cwd: string;
  env?: Record<string, string | undefined>;
  input?: string;
  timeoutMs?: number;
}

export interface ProcessResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface DirectoryEntry {
  name: string;
  path: string;
  type: "file" | "directory" | "symlink" | "other";
}

export type DiagnosticSeverity = "error" | "warning" | "info";
export type RuleScope = "file" | "directory" | "package" | "repo";

export interface Diagnostic {
  ruleId: string;
  severity: DiagnosticSeverity;
  message: string;
  path?: string;
  pathKind?: "file" | "directory";
  line?: number;
  column?: number;
  endLine?: number;
  endColumn?: number;
  scope: RuleScope;
  suggestedFix?: SuggestedFix;
  docsUrl?: string;
  metadata?: Record<string, unknown>;
  suppressible?: boolean;
}

export interface SuggestedFix {
  message: string;
  edits?: FileEdit[];
}

export type FileEdit =
  | {
      type: "deleteFile";
      path: string;
    }
  | {
      type: "replaceText";
      path: string;
      start: number;
      end: number;
      text: string;
    };

export interface RuleMetadata<TOptions = unknown> {
  id: string;
  name: string;
  description: string;
  defaultSeverity: DiagnosticSeverity;
  defaultEnabled?: boolean;
  preserveDiagnosticSeverity?: boolean;
  supports: ScanMode[];
  scope: RuleScope;
  requires: string[];
  fixable: "none" | "suggestion" | "edit";
  docsUrl?: string;
  defaultOptions?: TOptions;
  /** Additional root file-presence gate; explicit rule configuration still applies. */
  when?: FilePresenceCondition;
  /** Skip generated file contents through resolveConfig and diagnostic filtering. */
  ignoreGeneratedArtifacts?: boolean;
  /** Static contributions, collected before executing any rules. */
  generatedArtifacts?: GeneratedArtifactDefinition[];
}

export interface GeneratedArtifactDefinition {
  id: string;
  files: string[];
  excludedFiles?: string[];
  description?: string;
}

export interface GeneratedArtifactsConfig {
  defaults?: boolean;
  presets?: "build"[];
  include?: string[];
  exclude?: string[];
}

export interface GeneratedArtifactRuleOptions {
  /** Opt a content rule back into generated files. */
  includeGenerated?: boolean;
}

export interface GeneratedArtifacts {
  isGenerated(path: string): boolean;
  matching(path: string): GeneratedArtifactDefinition[];
}

export interface FilePresenceCondition {
  /** Filename globs, evaluated against files rather than directories. */
  allOf?: string[];
  anyOf?: string[];
  noneOf?: string[];
  /** Search the starting directory only, or include ancestors up to the QG root. */
  search?: "directory" | "ancestors";
}

export interface NearbyFileMatch {
  directory: string;
  paths: string[];
}

export interface FileDiscovery {
  matches(
    condition: FilePresenceCondition,
    directory?: string,
  ): Promise<boolean>;
  findNearest(
    patterns: string[],
    directory?: string,
  ): Promise<NearbyFileMatch | undefined>;
}

export interface RuleContext<TOptions = unknown> {
  root: string;
  mode: ScanMode;
  /** True when Git paths and file contents are selected from the index. */
  staged?: boolean;
  changes: ChangeEntry[];
  fs: FileSystemProvider;
  process: ProcessProvider;
  options: TOptions;
  severity: DiagnosticSeverity;
  resolveConfig(
    path: string,
    kind?: "file" | "directory",
  ): ResolvedRuleConfig<TOptions>;
  cache: RuleCache;
  discovery: FileDiscovery;
  artifacts: GeneratedArtifacts;
}

export interface RuleCache {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  clear(): Promise<void>;
}

export interface RuleCacheStore {
  forRule(ruleId: string): RuleCache;
  clearRule(ruleId: string): Promise<void>;
}

export interface ResolvedRuleConfig<TOptions = unknown> {
  /** Configured replacement for diagnostic messages. */
  message?: string;
  enabled: boolean;
  severity: DiagnosticSeverity;
  options: TOptions;
  /** Project-relative declaration directory per option; absent entries use the project root. */
  optionDirectories?: ReadonlyMap<string, string>;
}

export interface Rule<TOptions = unknown> {
  metadata: RuleMetadata<TOptions>;
  check(context: RuleContext<TOptions>): Promise<Diagnostic[]>;
}

export type RuleConfig<TOptions = unknown> =
  | DiagnosticSeverity
  | "off"
  | [DiagnosticSeverity, TOptions]
  | ["off", TOptions]
  | {
      severity?: DiagnosticSeverity | "off";
      options?: TOptions;
      /** Replace the message on diagnostics emitted by this rule. */
      message?: string;
    };

export type CheckConfig = {
  name: string;
  /** Working directory relative to the project root. */
  cwd?: string;
  timeoutMs?: number;
  message?: string;
} & (
  | { type?: "command"; command: string; args?: string[] }
  | {
      type: "node-test";
      files: string[];
      /** Project-relative input globs. Presence opts into caching test passes. */
      cacheInputs?: string[];
    }
  | { type: "jest"; args?: string[] }
  | { type: "vitest"; args?: string[] }
  | { type: "cargo"; args?: string[] }
  | {
      type: "unittest";
      python?: string;
      startDirectory?: string;
      pattern?: string;
      topLevelDirectory?: string;
    }
);

/** @deprecated Use CheckConfig for shared checks. */
export type PreCommitCheck = CheckConfig;

export interface QualityGateConfig {
  /** Optional CLI rule sets, installed separately in the project. */
  presets?: ("js" | "js-directives" | "js-test-fixtures")[];
  /** Root-only CLI list of trusted local files or installed rule packages. */
  ruleModules?: string[];
  /** Shared command/test checks, executed after rules by the CLI and hooks. */
  checks?: CheckConfig[];
  hooks?: {
    preCommit?: {
      /** Local hook setup at CLI startup; defaults to check. */
      installation?: "check" | "auto" | "off";
      /** Additional checks specific to pre-commit; shared checks run first. */
      checks?: CheckConfig[];
    };
  };
  artifacts?: { generated?: GeneratedArtifactsConfig };
  scan?: {
    defaultMode?: ScanMode;
    base?: string;
  };
  rules?: Record<string, RuleConfig>;
  overrides?: QualityGateOverride[];
}

export interface QualityGateOverride {
  files?: string[];
  excludedFiles?: string[];
  /** A project-relative base directory; files/excludedFiles become relative to it. */
  directory?: string;
  /** Project-relative directory that declared the options, independent of the match scope. */
  optionsDirectory?: string;
  scope?: "self" | "subtree";
  rules: Record<string, RuleConfig>;
}

export interface RunOptions {
  root: string;
  mode?: ScanMode;
  base?: string;
  head?: string;
  staged?: boolean;
  workingTree?: boolean;
  rules: Rule[];
  config?: QualityGateConfig;
  changedProvider?: ChangedProvider;
  fs?: FileSystemProvider;
  process?: ProcessProvider;
  cacheStore?: RuleCacheStore;
  generatedArtifacts?: GeneratedArtifactDefinition[];
  /** Reports elapsed milliseconds for scan preparation and each executed rule. */
  onTiming?: (phase: string, ms: number) => void;
}

export interface RunResult {
  mode: ScanMode;
  changes: ChangeEntry[];
  diagnostics: Diagnostic[];
}

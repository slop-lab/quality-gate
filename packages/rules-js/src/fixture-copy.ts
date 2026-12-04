import { posix } from "node:path";
import type {
  Diagnostic,
  GeneratedArtifactRuleOptions,
  Rule,
  RuleContext,
} from "@slop-lab/qg-core";
import ts from "typescript";

export interface NoDirectoryFixtureCopyOptions
  extends GeneratedArtifactRuleOptions {
  ignoredDirectories?: string[];
  testFileSuffixes?: string[];
}

const defaultOptions: Required<NoDirectoryFixtureCopyOptions> = {
  ignoredDirectories: [".git", "dist", "node_modules"],
  includeGenerated: false,
  testFileSuffixes: ["test", "spec"].flatMap((kind) =>
    ["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs"].map(
      (ext) => `.${kind}.${ext}`,
    ),
  ),
};

export const noDirectoryFixtureCopyRule: Rule<NoDirectoryFixtureCopyOptions> = {
  metadata: {
    id: "test/no-directory-fixture-copy",
    name: "No directory fixture copy",
    description:
      "Reports broad fixture helper calls and native fs copies with literal recursive: true in test files.",
    defaultSeverity: "warning",
    supports: ["changed", "full"],
    scope: "file",
    requires: ["fileContent", "directoryListings"],
    fixable: "suggestion",
    defaultOptions,
    ignoreGeneratedArtifacts: true,
  },
  async check(context) {
    const paths =
      context.mode === "changed"
        ? changedTestPaths(context)
        : await collectTestFiles(context);
    const diagnostics: Diagnostic[] = [];

    for (const path of paths) {
      const resolved = context.resolveConfig(path);
      const options = { ...defaultOptions, ...resolved.options };
      if (
        !resolved.enabled ||
        !isTestFile(path, options) ||
        shouldIgnoreDirectory(
          posix.dirname(path),
          options.ignoredDirectories,
        ) ||
        !(await context.fs.isFile(path))
      )
        continue;
      const content = await context.fs.readFile(path);
      for (const location of findCalls(content, path)) {
        diagnostics.push({
          ruleId: noDirectoryFixtureCopyRule.metadata.id,
          severity: resolved.severity,
          message:
            "Prefer focused createFixture data over copying a fixture directory.",
          path,
          line: location.line,
          column: location.column,
          scope: "file",
          suggestedFix: {
            message:
              "Inline only the files this test needs with createFixture(), or extract a small fixture factory.",
          },
        });
      }
    }

    return diagnostics;
  },
};

export const jsTestFixtureRules = [noDirectoryFixtureCopyRule];

interface Location {
  line: number;
  column: number;
}

function changedTestPaths(context: RuleContext): string[] {
  const paths = new Set<string>();
  for (const change of context.changes) {
    if (change.status !== "deleted") paths.add(change.path);
  }
  return [...paths].sort();
}

async function collectTestFiles(
  context: RuleContext<NoDirectoryFixtureCopyOptions>,
): Promise<string[]> {
  const files: string[] = [];
  const pending = ["."];

  for (
    let directory = pending.shift();
    directory !== undefined;
    directory = pending.shift()
  ) {
    if (
      shouldIgnoreDirectory(
        directory,
        context.options.ignoredDirectories ?? defaultOptions.ignoredDirectories,
      )
    ) {
      continue;
    }

    for (const entry of await context.fs.readDirectory(directory)) {
      if (entry.type === "directory") {
        pending.push(entry.path);
      } else if (entry.type === "file") {
        files.push(entry.path);
      }
    }
  }

  return files.sort();
}

function isTestFile(
  path: string,
  options: Required<NoDirectoryFixtureCopyOptions>,
): boolean {
  return options.testFileSuffixes.some((suffix) => path.endsWith(suffix));
}

function shouldIgnoreDirectory(path: string, ignored: string[]): boolean {
  const segments = path.split("/");
  return ignored.some((ignore) => segments.includes(ignore));
}

function findCalls(content: string, path: string): Location[] {
  const source = ts.createSourceFile(
    path,
    content,
    ts.ScriptTarget.Latest,
    true,
  );
  const locations: Location[] = [];
  const names = new Set(["createFixtureFromDirectory"]);
  const native = nativeCopyBindings(source);
  for (const statement of source.statements) {
    if (
      !ts.isImportDeclaration(statement) ||
      !ts.isStringLiteral(statement.moduleSpecifier) ||
      statement.moduleSpecifier.text !== "@slop-lab/qg-rule-test-utils"
    )
      continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings))
      for (const element of bindings.elements)
        if (
          (element.propertyName ?? element.name).text ===
          "createFixtureFromDirectory"
        )
          names.add(element.name.text);
  }
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isIdentifier(callee)
        ? callee
        : ts.isPropertyAccessExpression(callee)
          ? callee.name
          : undefined;
      if (
        name &&
        (names.has(name.text) || isRecursiveNativeCopy(node, native))
      ) {
        const position = source.getLineAndCharacterOfPosition(
          name.getStart(source),
        );
        locations.push({
          line: position.line + 1,
          column: position.character + 1,
        });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return locations;
}

function nativeCopyBindings(source: ts.SourceFile) {
  const modules = new Set<string>();
  const calls = new Set<string>();
  const add = (imported: string, local: string) => {
    if (imported === "promises") modules.add(local);
    if (imported === "cp" || imported === "cpSync") calls.add(local);
  };
  for (const statement of source.statements) {
    if (
      ts.isImportDeclaration(statement) &&
      ts.isStringLiteral(statement.moduleSpecifier) &&
      isFsModule(statement.moduleSpecifier.text)
    ) {
      const clause = statement.importClause;
      if (clause?.isTypeOnly) continue;
      if (clause?.name) modules.add(clause.name.text);
      const bindings = clause?.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings))
        modules.add(bindings.name.text);
      if (bindings && ts.isNamedImports(bindings)) {
        for (const element of bindings.elements) {
          if (!element.isTypeOnly)
            add((element.propertyName ?? element.name).text, element.name.text);
        }
      }
    } else if (ts.isVariableStatement(statement)) {
      for (const { initializer, name } of statement.declarationList
        .declarations) {
        if (!initializer || !isFsRequire(initializer)) continue;
        if (ts.isIdentifier(name)) modules.add(name.text);
        else if (ts.isObjectBindingPattern(name)) {
          for (const element of name.elements) {
            if (!ts.isIdentifier(element.name) || element.dotDotDotToken)
              continue;
            const property = element.propertyName ?? element.name;
            if (ts.isIdentifier(property) || ts.isStringLiteral(property))
              add(property.text, element.name.text);
          }
        }
      }
    }
  }
  return { modules, calls };
}

function isFsModule(name: string): boolean {
  return /^(?:node:)?fs(?:\/promises)?$/.test(name);
}

function isFsRequire(expression: ts.Expression): boolean {
  if (
    ts.isPropertyAccessExpression(expression) &&
    expression.name.text === "promises"
  )
    return isFsRequire(expression.expression);
  if (!ts.isCallExpression(expression)) return false;
  const [argument] = expression.arguments;
  return (
    ts.isIdentifier(expression.expression) &&
    expression.expression.text === "require" &&
    argument !== undefined &&
    ts.isStringLiteral(argument) &&
    isFsModule(argument.text)
  );
}

function isRecursiveNativeCopy(
  call: ts.CallExpression,
  bindings: ReturnType<typeof nativeCopyBindings>,
): boolean {
  const options = call.arguments[2];
  if (!options || !ts.isObjectLiteralExpression(options)) return false;
  const callee = call.expression;
  if (ts.isIdentifier(callee)) {
    if (!bindings.calls.has(callee.text)) return false;
  } else if (ts.isPropertyAccessExpression(callee)) {
    if (callee.name.text !== "cp" && callee.name.text !== "cpSync")
      return false;
    const member = callee.expression;
    const receiver =
      ts.isPropertyAccessExpression(member) && member.name.text === "promises"
        ? member.expression
        : member;
    if (
      !(ts.isIdentifier(receiver) && bindings.modules.has(receiver.text)) &&
      !isFsRequire(receiver)
    )
      return false;
  } else return false;

  // A later spread or computed key could overwrite the literal value.
  for (let index = options.properties.length - 1; index >= 0; index--) {
    const property = options.properties[index];
    if (!property || ts.isSpreadAssignment(property)) return false;
    const key = property.name;
    const name = key && ts.isComputedPropertyName(key) ? key.expression : key;
    if (
      !name ||
      (!ts.isIdentifier(name) &&
        !ts.isStringLiteral(name) &&
        !ts.isNumericLiteral(name))
    )
      return false;
    if (key && ts.isComputedPropertyName(key) && ts.isIdentifier(name))
      return false;
    if (name.text === "recursive")
      return (
        ts.isPropertyAssignment(property) &&
        property.initializer.kind === ts.SyntaxKind.TrueKeyword
      );
  }
  return false;
}

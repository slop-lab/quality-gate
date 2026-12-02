// @ts-check
import { createFilePathRule, createRuleProvider } from "@slop-lab/qg-core";

const publicPackage = createFilePathRule({
  id: "project/public-package",
  name: "Public package contract",
  description:
    "Keeps package names, release metadata, and npm dependencies consistent.",
  requires: ["fileContent"],
  recheckOnChanges: ["package.json", "packages/*/package.json"],
  defaultOptions: {
    files: ["packages/*/package.json"],
    packagePrefix: "@slop-lab/qg",
  },
  async validate(path, context) {
    const manifest = JSON.parse(await context.fs.readFile(path));
    const root = JSON.parse(await context.fs.readFile("package.json"));
    const directory = path.split("/")[1];
    const expectedName =
      directory === "cli"
        ? context.options.packagePrefix
        : `${context.options.packagePrefix}-${directory}`;
    const issues = [];
    if (manifest.name !== expectedName)
      issues.push(`name must be ${expectedName}`);
    if (typeof manifest.version !== "string" || !manifest.version)
      issues.push("version must be a non-empty string");
    if (manifest.license !== root.license)
      issues.push(`license must match root package.json (${root.license})`);
    if (manifest.engines?.node !== root.engines?.node)
      issues.push("Node.js engine requirement must match root package.json");
    if (manifest.private || manifest.publishConfig?.access !== "public")
      issues.push("workspace packages must publish with public access");
    for (const field of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      for (const [name, version] of Object.entries(manifest[field] ?? {})) {
        if (typeof version === "string" && version.startsWith("workspace:"))
          issues.push(`${field}.${name} must use an npm-publishable version`);
        if (
          name.startsWith(`${context.options.packagePrefix}-`) ||
          name === context.options.packagePrefix
        ) {
          if (
            typeof version !== "string" ||
            !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)
          )
            issues.push(`${field}.${name} must use an exact semantic version`);
          const dependencyDirectory =
            name === context.options.packagePrefix
              ? "cli"
              : name.slice(`${context.options.packagePrefix}-`.length);
          const dependencyPath = `packages/${dependencyDirectory}/package.json`;
          try {
            const dependency = JSON.parse(
              await context.fs.readFile(dependencyPath),
            );
            if (dependency.name !== name)
              issues.push(
                `${field}.${name} must reference its matching workspace manifest`,
              );
          } catch {
            issues.push(`${field}.${name} has no workspace manifest`);
          }
        }
      }
    }
    return issues.length ? issues.join("; ") : undefined;
  },
});

export const ruleProvider = createRuleProvider([publicPackage]);

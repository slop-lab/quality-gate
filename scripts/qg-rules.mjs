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
    const repository = "git+https://github.com/slop-lab/quality-gate.git";
    const expectedName =
      directory === "cli"
        ? context.options.packagePrefix
        : `${context.options.packagePrefix}-${directory}`;
    const issues = [];
    if (manifest.name !== expectedName)
      issues.push(`name must be ${expectedName}`);
    if (
      !/^\d+\.\d+\.\d+$/.test(manifest.version) ||
      manifest.version !== root.version
    )
      issues.push(`version must match the release version (${root.version})`);
    if (manifest.license !== root.license)
      issues.push(`license must match root package.json (${root.license})`);
    if (manifest.engines?.node !== root.engines?.node)
      issues.push("Node.js engine requirement must match root package.json");
    if (manifest.private || manifest.publishConfig?.access !== "public")
      issues.push("workspace packages must publish with public access");
    if (
      manifest.repository?.type !== "git" ||
      manifest.repository?.url !== repository ||
      manifest.repository?.directory !== `packages/${directory}`
    )
      issues.push(
        "repository must identify this package's GitHub source directory",
      );
    if (
      !Array.isArray(manifest.files) ||
      JSON.stringify(manifest.files.slice().sort()) !==
        JSON.stringify([
          "dist/*.d.mts",
          "dist/*.d.mts.map",
          "dist/*.mjs",
          "dist/*.mjs.map",
        ])
    )
      issues.push(
        "files must allow only built modules, types, and their source maps",
      );
    if (
      manifest.exports?.["."] !== "./dist/index.mjs" ||
      manifest.exports?.["./package.json"] !== "./package.json" ||
      Object.entries(manifest.exports).some(
        ([key, target]) =>
          key !== "./package.json" &&
          (typeof target !== "string" ||
            !/^\.\/dist\/[a-z0-9-]+\.mjs$/.test(target)),
      )
    )
      issues.push("exports must expose built modules and package.json");
    for (const field of [
      "dependencies",
      "devDependencies",
      "peerDependencies",
      "optionalDependencies",
    ]) {
      for (const [name, version] of Object.entries(manifest[field] ?? {})) {
        if (
          name.startsWith("@this-project/") ||
          (typeof version === "string" &&
            version.startsWith("npm:@this-project/"))
        )
          issues.push(
            `${field}.${name} must not reference a private workspace`,
          );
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
            else if (version !== dependency.version)
              issues.push(
                `${field}.${name} must match the workspace version (${dependency.version})`,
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

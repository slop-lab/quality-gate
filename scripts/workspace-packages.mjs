// @ts-check
import { existsSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";

/** @param {string} directory */
export function findWorkspacePackages(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        existsSync(join(directory, entry.name, "package.json")),
    )
    .map((entry) => join(directory, entry.name));
}

/** Remove only generated dist directories, including leftovers from renamed packages.
 * @param {string} directory
 */
export function cleanWorkspaceBuildOutputs(directory) {
  const root = realpathSync(directory);
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const output = join(root, entry.name, "dist");
    const path = relative(root, output);
    if (
      isAbsolute(path) ||
      path === ".." ||
      path.startsWith(`..${process.platform === "win32" ? "\\" : "/"}`)
    )
      throw new Error(
        `Build output is outside the packages directory: ${output}`,
      );
    rmSync(output, { recursive: true, force: true });
  }
}

export const runtimeFields = /** @type {const} */ ([
  "dependencies",
  "optionalDependencies",
  "peerDependencies",
]);

/** @template {{manifest: {name: string, dependencies?: Record<string, string>, optionalDependencies?: Record<string, string>, peerDependencies?: Record<string, string>}}} T
 * @param {T[]} packages
 */
export function orderRuntimePackages(packages) {
  const byName = new Map(packages.map((pkg) => [pkg.manifest.name, pkg]));
  if (byName.size !== packages.length)
    throw new Error("Duplicate package name");
  const pending = new Set(packages);
  const ordered = [];
  while (pending.size > 0) {
    const next = [...pending].find(({ manifest }) =>
      runtimeFields.every((field) =>
        Object.keys(manifest[field] ?? {}).every((name) => {
          const dependency = byName.get(name);
          return !dependency || !pending.has(dependency);
        }),
      ),
    );
    if (!next) throw new Error("Cycle in workspace runtime dependencies");
    ordered.push(next);
    pending.delete(next);
  }
  return ordered;
}

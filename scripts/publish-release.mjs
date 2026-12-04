// @ts-check
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  findWorkspacePackages,
  orderRuntimePackages,
} from "./workspace-packages.mjs";

const flag = process.argv[2];
if (
  process.argv.length > 3 ||
  (flag !== undefined && flag !== "--dry-run" && flag !== "--plan")
) {
  console.error("Usage: node scripts/publish-release.mjs [--plan|--dry-run]");
  process.exit(1);
}

const root = fileURLToPath(new URL("../", import.meta.url));
const workspaces = orderRuntimePackages(
  findWorkspacePackages(join(root, "packages")).map((directory) => {
    const manifest = JSON.parse(
      readFileSync(join(directory, "package.json"), "utf8"),
    );
    if (
      manifest.private ||
      manifest.publishConfig?.access !== "public" ||
      !/^@slop-lab\/qg(?:-[a-z0-9-]+)?$/.test(manifest.name) ||
      !/^\d+\.\d+\.\d+$/.test(manifest.version)
    ) {
      throw new Error(`Unexpected public manifest in ${directory}`);
    }
    return { manifest };
  }),
);
if (flag === "--plan") {
  for (const {
    manifest: { name, version },
  } of workspaces)
    console.log(`${name}@${version}`);
  process.exit(0);
}

for (const {
  manifest: { name: workspace },
} of workspaces) {
  const args = [
    "publish",
    "--workspace",
    workspace,
    "--access",
    "public",
    "--registry=https://registry.npmjs.org/",
  ];
  if (flag === "--dry-run") args.push(flag);

  // Workspace names were validated before building Windows command strings.
  const windows = process.platform === "win32";
  const result = spawnSync(
    windows ? (process.env.ComSpec ?? "cmd.exe") : "npm",
    windows ? ["/d", "/s", "/c", ["npm", ...args].join(" ")] : args,
    { cwd: root, stdio: "inherit" },
  );
  if (result.status === 0) continue;

  console.error(`Publish failed for ${workspace}.`);
  if (result.error) console.error(result.error.message);
  if (result.signal) console.error(`Terminated by ${result.signal}.`);
  process.exit(result.status ?? 1);
}

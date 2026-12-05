// @ts-check
import { execFile } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";

const exec = promisify(execFile);
const currentCli = fileURLToPath(
  new URL("../packages/cli/dist/index.mjs", import.meta.url),
);
const fixtures = new URL(
  "./fixtures/consumer-regression.json",
  import.meta.url,
);
// cspell:words lrad
const consumers = ["knowledge-atlas", "dcm", "wikai", "lrad-cc"];
const baselineRevision = "019f454ab47da25aa3bbb1eb931c67868afabd98";

/**
 * @typedef {{ruleId: string, severity: string, message: string, path?: string,
 *   pathKind?: string, line?: number, column?: number, endLine?: number, endColumn?: number}} Finding
 * @typedef {{files: Record<string, string>, previous: Finding[], expected: Finding[]}} Fixture
 */

/** @param {string} cwd @param {...string} args */
async function git(cwd, ...args) {
  return (await exec("git", args, { cwd })).stdout.trimEnd();
}

/** @param {string} entry @param {string} cwd */
export async function scan(entry, cwd) {
  const start = performance.now();
  const { stdout, code } = await exec(
    process.execPath,
    [entry, "check", "--full", "--rules-only", "--format", "json"],
    { cwd, timeout: 240_000, maxBuffer: 64 * 1024 * 1024 },
  ).then(
    ({ stdout }) => ({ stdout, code: 0 }),
    (error) => {
      if (error.code !== 1) {
        throw new Error(
          `QG failed (${error.signal ?? error.code}): ${error.stderr?.trimEnd() ?? ""}`,
        );
      }
      return { stdout: error.stdout, code: 1 };
    },
  );
  const ms = performance.now() - start;
  const result = JSON.parse(stdout);
  if (result?.mode !== "full" || !Array.isArray(result.diagnostics)) {
    throw new Error("Expected a full-scan JSON result from QG");
  }
  /** @type {Finding[]} */
  const findings = result.diagnostics.map((/** @type {Finding} */ finding) => {
    const { ruleId, severity, message, path } = finding;
    if (
      typeof ruleId !== "string" ||
      typeof message !== "string" ||
      !["error", "warning", "info"].includes(severity)
    ) {
      throw new Error("Invalid QG diagnostic");
    }
    return {
      ruleId,
      severity,
      message,
      path:
        path !== undefined && isAbsolute(path)
          ? relative(cwd, path).split(sep).join("/")
          : path,
      pathKind: finding.pathKind,
      line: finding.line,
      column: finding.column,
      endLine: finding.endLine,
      endColumn: finding.endColumn,
    };
  });
  if (code !== Number(findings.some(({ severity }) => severity === "error"))) {
    throw new Error(`QG exit code ${code} does not match its diagnostics`);
  }
  return { ms, findings };
}

/** @param {Finding[]} previous @param {Finding[]} current */
export function compare(previous, current) {
  // An extra occurrence of an identical diagnostic is a change.
  /** @type {Map<string, { finding: Finding, count: number }>} */
  const counts = new Map();
  /** @param {Finding[]} findings @param {number} sign */
  function countFindings(findings, sign) {
    for (const finding of findings) {
      const key = JSON.stringify([
        finding.ruleId,
        finding.severity,
        finding.path,
        finding.pathKind,
        finding.line,
        finding.column,
        finding.endLine,
        finding.endColumn,
        finding.message,
      ]);
      const item = counts.get(key);
      if (item) item.count += sign;
      else counts.set(key, { finding, count: sign });
    }
  }
  countFindings(previous, -1);
  countFindings(current, 1);
  /** @type {{removed: Finding[], added: Finding[]}} */
  const delta = { removed: [], added: [] };
  for (const key of [...counts.keys()].sort()) {
    const item = counts.get(key);
    if (!item) continue;
    const { finding, count } = item;
    for (let i = 0; i < Math.abs(count); i++) {
      (count < 0 ? delta.removed : delta.added).push(finding);
    }
  }
  return delta;
}

export async function loadFixtures() {
  return /** @type {Record<string, Fixture>} */ (
    JSON.parse(await readFile(fixtures, "utf8"))
  );
}

/** @param {string} root @param {Fixture} fixture */
export async function writeFixture(root, { files }) {
  await mkdir(root);
  await git(root, "init", "--quiet", "--template=");
  await writeFile(join(root, ".gitattributes"), "* text=auto eol=lf\n");
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  await git(root, "add", "--all", "--force");
}

/** @param {{findings: Finding[], times: number[]}} sample @param {string} entry @param {string} root */
async function measure(sample, entry, root) {
  const next = await scan(entry, root);
  if (sample.times.length) {
    const delta = compare(sample.findings, next.findings);
    if (delta.removed.length || delta.added.length) {
      throw new Error(`Diagnostics changed between scans of ${entry}`);
    }
  } else {
    sample.findings = next.findings;
  }
  sample.times.push(next.ms);
}

/** @param {number[]} times */
function timing(times) {
  const ordered = [...times].sort((a, b) => a - b);
  const median =
    (ordered[Math.floor((ordered.length - 1) / 2)] +
      ordered[Math.floor(ordered.length / 2)]) /
    2;
  return { samplesMs: times.map(Math.round), medianMs: Math.round(median) };
}

/** @param {string} root */
async function cleanRevision(root) {
  if (
    (await realpath(await git(root, "rev-parse", "--show-toplevel"))) !==
      root ||
    (await git(root, "status", "--porcelain", "--untracked-files=all"))
  ) {
    throw new Error(
      "Expected a clean, isolated consumer checkout at its Git root",
    );
  }
  return git(root, "rev-parse", "HEAD");
}

async function main() {
  const { values } = parseArgs({
    options: {
      baseline: { type: "string" },
      current: { type: "string", default: currentCli },
      repos: { type: "string" },
      runs: { type: "string", default: "3" },
      help: { type: "boolean" },
    },
  });
  if (values.help) {
    console.log(
      "Usage: node scripts/consumer-regression.mjs [--baseline <cli-entry>] [--current <cli-entry>] [--repos <directory>] [--runs <count>]",
    );
    return 0;
  }
  if (values.repos && !values.baseline)
    throw new Error(
      "--repos requires --baseline to point to a built QG CLI entry",
    );
  const runs = Number(values.runs);
  if (!Number.isSafeInteger(runs) || runs < 1)
    throw new Error("--runs must be a positive integer");
  const previous = values.baseline
    ? await realpath(resolve(values.baseline))
    : undefined;
  const current = await realpath(resolve(values.current));
  const report = {
    previous: previous ?? baselineRevision,
    baselineSource: previous ? "live" : "saved",
    current,
    mode: values.repos ? "repositories" : "fixtures",
    results: /** @type {object[]} */ ([]),
  };
  const cases = values.repos ? undefined : await loadFixtures();
  const temporary = values.repos
    ? undefined
    : await mkdtemp(join(tmpdir(), "qg-consumers-"));
  let status = 0;
  try {
    for (const consumer of cases ? Object.keys(cases) : consumers) {
      try {
        const fixture = cases?.[consumer];
        const root = await (values.repos
          ? realpath(join(values.repos, consumer))
          : prepareFixture(temporary, consumer, fixture));
        const revision = values.repos ? await cleanRevision(root) : undefined;
        /** @type {{findings: Finding[], times: number[]}} */
        const before = { findings: fixture ? fixture.previous : [], times: [] };
        /** @type {{findings: Finding[], times: number[]}} */
        const after = { findings: [], times: [] };
        for (let i = 0; i < runs; i++) {
          if (previous && i % 2 === 0) await measure(before, previous, root);
          await measure(after, current, root);
          if (previous && i % 2 === 1) await measure(before, previous, root);
        }
        if (values.repos && revision !== (await cleanRevision(root))) {
          throw new Error("Consumer revision changed during scan");
        }
        const delta = compare(before.findings, after.findings);
        // Report known historical changes, but fail the offline gate only
        // when the current scan differs from the reviewed expectations.
        const unexpected =
          !previous && fixture
            ? compare(fixture.expected, after.findings)
            : undefined;
        const gate = unexpected ?? delta;
        if (gate.removed.length || gate.added.length)
          status = Math.max(status, 1);
        report.results.push({
          consumer,
          revision,
          previous: {
            diagnostics: before.findings.length,
            ...(previous ? timing(before.times) : {}),
          },
          current: {
            diagnostics: after.findings.length,
            ...timing(after.times),
          },
          ...delta,
          unexpected,
        });
      } catch (error) {
        status = 2;
        report.results.push({
          consumer,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  } finally {
    if (temporary) await rm(temporary, { recursive: true, force: true });
  }
  console.log(JSON.stringify(report, null, 2));
  return status;
}

/** @param {string | undefined} temporary @param {string} consumer @param {Fixture | undefined} fixture */
async function prepareFixture(temporary, consumer, fixture) {
  if (!temporary || !fixture)
    throw new Error(`Missing fixture for ${consumer}`);
  const root = join(temporary, consumer);
  await writeFixture(root, fixture);
  return root;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    process.exitCode = await main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}

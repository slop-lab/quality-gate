import assert from "node:assert/strict";
import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { NodeProcessProvider } from "./process.js";

test("process provider forwards stdin and merges configured environment with the host", async () => {
  const result = await new NodeProcessProvider().exec({
    command: process.execPath,
    args: [
      "-e",
      "process.stdin.setEncoding('utf8'); let input=''; process.stdin.on('data', x => input+=x); process.stdin.on('end', () => console.log(JSON.stringify([input,process.env.QG_TEST_VALUE,!!process.env.PATH])));",
    ],
    cwd: process.cwd(),
    env: { QG_TEST_VALUE: "configured" },
    input: "snapshot\n",
  });
  assert.equal(result.exitCode, 0);
  assert.deepEqual(JSON.parse(result.stdout), [
    "snapshot\n",
    "configured",
    true,
  ]);
});

test("process provider distinguishes tool exit codes from spawn failures and timeouts", async () => {
  const provider = new NodeProcessProvider();
  const options = { command: process.execPath, cwd: process.cwd() };
  assert.equal(
    (await provider.exec({ ...options, args: ["-e", "process.exit(2)"] }))
      .exitCode,
    2,
  );
  await assert.rejects(
    provider.exec({
      ...options,
      command: "qg-nonexistent-executable",
      args: [],
    }),
  );
  await assert.rejects(
    provider.exec({
      ...options,
      args: ["-e", "setInterval(()=>{},1000)"],
      timeoutMs: 100,
    }),
  );
});

test("a child that catches SIGTERM cannot outlast the execution timeout", {
  skip: process.platform === "win32",
}, async () => {
  await assert.rejects(
    new NodeProcessProvider().exec({
      command: process.execPath,
      args: [
        "-e",
        "process.on('SIGTERM', () => {}); setTimeout(() => process.exit(0), 1500);",
      ],
      cwd: process.cwd(),
      timeoutMs: 500,
    }),
    { killed: true, signal: "SIGKILL" },
  );
});

test("a denied executable rejects without preventing a later invocation", {
  skip: process.platform === "win32",
}, async (t) => {
  const root = await mkdtemp(join(tmpdir(), "qg-process-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const command = join(root, "tool");
  await writeFile(command, '#!/bin/sh\nprintf "%s\\n" "$1" >&2\nexit 7\n');
  await chmod(command, 0o600);
  const provider = new NodeProcessProvider();
  const options = {
    command,
    cwd: root,
    args: ["literal argument; with spaces"],
  };
  await assert.rejects(provider.exec(options), { code: "EACCES" });
  await chmod(command, 0o700);
  assert.deepEqual(await provider.exec(options), {
    exitCode: 7,
    stdout: "",
    stderr: "literal argument; with spaces\n",
  });
});

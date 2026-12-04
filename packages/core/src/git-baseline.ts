import type { RuleContext } from "./types.js";

export interface GitBaselineOptions {
  /** Full Git commit ID, or false to disable an inherited baseline. */
  baselineCommit?: string | false;
}

/** Compare violations against regular files at the same path in a fixed Git tree. */
export class GitBaseline {
  private readonly trees = new Map<string, Promise<Map<string, string>>>();

  constructor(
    private readonly context: Pick<RuleContext, "root" | "process">,
  ) {}

  async read(commit: GitBaselineOptions["baselineCommit"], path: string) {
    if (commit === undefined || commit === false) return undefined;
    if (
      typeof commit !== "string" ||
      !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)
    )
      throw new Error(
        "baselineCommit must be a full lowercase Git commit ID or false.",
      );
    let tree = this.trees.get(commit);
    if (!tree) {
      tree = this.load(commit);
      this.trees.set(commit, tree);
    }
    const blob = (await tree).get(path);
    return blob ? await this.git("cat-file", "blob", blob) : undefined;
  }

  private async load(commit: string) {
    if ((await this.git("cat-file", "-t", commit)).trim() !== "commit")
      throw new Error(`baselineCommit ${commit} is not a Git commit.`);
    const tree = await this.git("ls-tree", "-rz", commit);
    const paths = new Map<string, string>();
    for (const entry of tree.split("\0")) {
      const file = /^100(?:644|755) blob ([a-f0-9]+)\t([\s\S]+)$/.exec(entry);
      if (file?.[1] && file[2]) paths.set(file[2], file[1]);
    }
    return paths;
  }

  private async git(...args: string[]) {
    const result = await this.context.process.exec({
      command: "git",
      args: ["--no-replace-objects", ...args],
      cwd: this.context.root,
      env: { GIT_NO_LAZY_FETCH: "1" },
    });
    if (result.exitCode !== 0)
      throw new Error(
        `Cannot read baselineCommit from local Git objects: git ${args.join(" ")}: ${result.stderr.trim()}`,
      );
    return result.stdout;
  }
}

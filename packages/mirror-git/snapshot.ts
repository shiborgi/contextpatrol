import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function withSnapshot<T>(
  mirror: string,
  sha: string,
  use: (root: string) => Promise<T>,
): Promise<T> {
  const temporary = await mkdtemp(join(tmpdir(), "contextpatrol-"));
  const root = join(temporary, "tree");
  const git = async (...args: string[]) => {
    const child = Bun.spawn(
      [
        "git",
        "-c",
        `safe.directory=${mirror}`,
        "--git-dir",
        mirror,
        "--work-tree",
        root,
        "-c",
        "core.fsmonitor=false",
        "-c",
        "protocol.allow=never",
        "-c",
        "core.hooksPath=/dev/null",
        "-c",
        "core.protectHFS=true",
        "-c",
        "core.protectNTFS=true",
        ...args,
      ],
      {
        cwd: root,
        env: {
          PATH: process.env.PATH ?? "/usr/bin:/bin",
          GIT_CONFIG_NOSYSTEM: "1",
          GIT_CONFIG_GLOBAL: "/dev/null",
          GIT_NO_REPLACE_OBJECTS: "1",
          GIT_ATTR_NOSYSTEM: "1",
          GIT_INDEX_FILE: join(temporary, "index"),
          GIT_NO_LAZY_FETCH: "1",
        },
        stdout: "pipe",
        stderr: "ignore",
        timeout: 30_000,
      },
    );
    const [output, code] = await Promise.all([
      new Response(child.stdout).text(),
      child.exited,
    ]);
    if (code !== 0) throw new Error("Mirror snapshot unavailable");
    return output.trim();
  };
  try {
    await mkdir(root);
    const commit = await git("rev-parse", "--verify", `${sha}^{commit}`);
    if (commit !== sha) throw new Error("Mirror commit mismatch");
    await git("read-tree", commit);
    await git("checkout-index", "--all");
    return await use(root);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

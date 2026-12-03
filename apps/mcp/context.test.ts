import { expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import example from "../../contract/contextpatrol/example.json" with { type: "json" };
import {
  contextRequest,
  contextResponse,
  renderContext,
} from "../../contract/contextpatrol/protocol.ts";
import { withSnapshot } from "../../packages/mirror-git/snapshot.ts";
import { openContext } from "./context.ts";
import { openDocumentation } from "./documentation.ts";
import { contextHttp } from "./http.ts";

function git(cwd: string, ...argv: string[]) {
  const result = Bun.spawnSync(["git", ...argv], { cwd });
  if (result.exitCode !== 0) throw new Error(result.stderr.toString());
  return result.stdout.toString().trim();
}

test("analyzes the exact detached commit once for concurrent and later tasks", async () => {
  const directory = mkdtempSync(join(tmpdir(), "context-mirror-"));
  try {
    git(directory, "init", "-q");
    writeFileSync(join(directory, ".gitattributes"), "database.ts export-ignore\n");
    writeFileSync(
      join(directory, "database.ts"),
      "export const sqlite = 'original';\n",
    );
    writeFileSync(
      join(directory, "app.ts"),
      "import { sqlite } from './database';\nconsole.log(sqlite);\n",
    );
    const commit = () =>
      git(
        directory,
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.com",
        "commit",
        "-qam",
        "snapshot",
      );
    git(directory, "add", ".");
    commit();
    const commitSha = git(directory, "rev-parse", "HEAD");
    writeFileSync(join(directory, "database.ts"), "export const sqlite = 'latest';\n");
    commit();
    git(directory, "clone", "-q", "--bare", ".", "example__project.git");
    let snapshots = 0;
    const get = openContext(
      directory,
      new Set(["example/project"]),
      (mirror, sha, use) => {
        snapshots++;
        return withSnapshot(mirror, sha, use);
      },
    );
    const request = { ...example.request, commitSha, task: "sqlite" };
    const [first, second] = await Promise.all([
      get(request),
      get({ ...request, task: "app" }),
    ]);
    expect(first.commitSha).toBe(commitSha);
    expect(first.files.find((file) => file.path === "database.ts")?.excerpt).toContain(
      "original",
    );
    expect(first.imports).toContainEqual({ from: "app.ts", to: "database.ts" });
    expect(second.files[0]?.path).toBe("app.ts");
    const limited = await get({ ...request, maxBytes: 1024 });
    expect(Buffer.byteLength(renderContext(limited))).toBeLessThanOrEqual(1024);
    expect(snapshots).toBe(1);
    await expect(get({ ...request, repository: "example/unknown" })).rejects.toThrow();
    await expect(get({ ...request, commitSha: "0".repeat(40) })).rejects.toThrow();
    expect(snapshots).toBe(2);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("authenticated stateless MCP declares and serves the shared contract", async () => {
  const token = crypto.randomUUID();
  const handler = contextHttp(token, {
    codebase: async (request) => {
      expect(request).toEqual(contextRequest.parse(example.request));
      return contextResponse.parse(example.response);
    },
    documentation: openDocumentation(null),
  });
  const origin = "http://localhost";
  const post = (method: string, params: object, authorization = "") =>
    handler(
      new Request(`${origin}/mcp`, {
        method: "POST",
        headers: {
          authorization,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      }),
    );
  expect((await handler(new Request(`${origin}/health`))).ok).toBe(true);
  expect((await post("tools/list", {})).status).toBe(401);
  const auth = `Bearer ${token}`;
  const listed = await (await post("tools/list", {}, auth)).json();
  expect(listed.result.tools.map((tool: { name: string }) => tool.name)).toEqual([
    "get_codebase",
    "get_documentation",
  ]);
  const called = await (
    await post("tools/call", { name: "get_codebase", arguments: example.request }, auth)
  ).json();
  expect(called.result.structuredContent).toEqual(example.response);
  const docs = await (
    await post(
      "tools/call",
      { name: "get_documentation", arguments: example.documentationRequest },
      auth,
    )
  ).json();
  expect(docs.result.isError).toBe(true);
  expect(docs.result.content).toEqual([
    { type: "text", text: "Documentation is not configured" },
  ]);
});

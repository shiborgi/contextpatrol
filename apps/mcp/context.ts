import { join } from "node:path";
import {
  type ContextRequest,
  type ContextResponse,
  renderContext,
} from "../../contract/contextpatrol/protocol.ts";
import { withSnapshot } from "../../packages/mirror-git/snapshot.ts";
import { PROTOCOL_VERSION, parseQuery, VERSION } from "../../src/contracts.ts";
import { type Analysis, analyze, selectContext } from "../../src/query.ts";

const CACHE_SIZE = 4;

export function openContext(
  mirrors: string,
  repositories: ReadonlySet<string>,
  snapshot = withSnapshot,
) {
  const cached = new Map<string, Promise<Analysis>>();
  const running = new Map<string, Promise<Analysis>>();

  function analysis(repository: string, sha: string): Promise<Analysis> {
    if (!repositories.has(repository)) throw new Error("Repository unavailable");
    const key = JSON.stringify([repository, sha, VERSION]);
    const existing = running.get(key) ?? cached.get(key);
    if (existing) {
      if (cached.delete(key)) cached.set(key, existing);
      return existing;
    }
    if (running.size >= CACHE_SIZE) throw new Error("ContextPatrol busy");
    const mirror = join(mirrors, `${repository.replace("/", "__")}.git`);
    const pending = snapshot(mirror, sha, analyze)
      .then((result) => {
        cached.set(key, pending);
        const oldest = cached.keys().next();
        if (cached.size > CACHE_SIZE && !oldest.done) cached.delete(oldest.value);
        return result;
      })
      .finally(() => running.delete(key));
    running.set(key, pending);
    return pending;
  }

  return async ({
    repository,
    commitSha,
    task,
    maxBytes,
  }: ContextRequest): Promise<ContextResponse> => {
    const source = await analysis(repository, commitSha);
    const result = selectContext(
      source,
      parseQuery({
        protocolVersion: PROTOCOL_VERSION,
        root: mirrors,
        profile: "implementation",
        task,
        budget: { maxBytes, maxFiles: 12 },
      }),
    );
    const response: ContextResponse = {
      commitSha,
      files: result.files.map(({ path, language, reasons, excerpt }) => ({
        path,
        language,
        references: reasons,
        ...(excerpt === undefined ? {} : { excerpt }),
      })),
      imports: result.graph.edges.map(({ from, to }) => ({ from, to })),
      truncated: result.stats.truncated,
    };
    while (Buffer.byteLength(renderContext(response)) > maxBytes) {
      response.truncated = true;
      const last = response.files.at(-1);
      if (!last) throw new Error("Context exceeds byte limit");
      if (last.excerpt !== undefined) {
        delete last.excerpt;
      } else {
        response.files.pop();
        response.imports = response.imports.filter(
          ({ from, to }) => from !== last.path && to !== last.path,
        );
      }
    }
    return response;
  };
}

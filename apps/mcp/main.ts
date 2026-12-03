import { readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import { z } from "zod";
import { repositoryName } from "../../contract/contextpatrol/protocol.ts";
import { openContext } from "./context.ts";
import { openDocumentation } from "./documentation.ts";
import { docsEndpoint, groundedDocsSearch } from "./grounded.ts";
import { contextHttp } from "./http.ts";
import { openRepositoryMarkdown } from "./repomix-markdown.ts";

const {
  CONTEXTPATROL_HOST = "127.0.0.1",
  CONTEXTPATROL_TOKEN_FILE,
  CONTEXTPATROL_MIRRORS,
  CONTEXTPATROL_REPOSITORIES,
  CONTEXTPATROL_PORT,
  CONTEXTPATROL_DOCS_URL,
} = process.env;
const port = Number(CONTEXTPATROL_PORT);
if (
  !CONTEXTPATROL_TOKEN_FILE ||
  !CONTEXTPATROL_MIRRORS ||
  !isAbsolute(CONTEXTPATROL_MIRRORS) ||
  !CONTEXTPATROL_REPOSITORIES ||
  !Number.isInteger(port) ||
  port < 1 ||
  port > 65535
) {
  throw new Error(
    "Configure port, token file, absolute mirror directory and repository allowlist",
  );
}
const token = readFileSync(CONTEXTPATROL_TOKEN_FILE, "utf8").trim();
if (!token) throw new Error("ContextPatrol token file is empty");
const repos = z
  .array(repositoryName)
  .min(1)
  .parse(CONTEXTPATROL_REPOSITORIES.split(",").map((repo) => repo.trim()));
const docsUrl = CONTEXTPATROL_DOCS_URL?.trim();
const allowed = new Set(repos);
Bun.serve({
  hostname: CONTEXTPATROL_HOST,
  port,
  maxRequestBodySize: 65_536,
  fetch: contextHttp(token, {
    codebase: openContext(CONTEXTPATROL_MIRRORS, allowed),
    documentation: openDocumentation(
      docsUrl ? groundedDocsSearch(docsEndpoint(docsUrl)) : null,
      openRepositoryMarkdown(CONTEXTPATROL_MIRRORS, allowed),
    ),
  }),
});

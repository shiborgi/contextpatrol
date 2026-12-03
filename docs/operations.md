# ContextPatrol MCP operations

The MCP service uses Bun and Git. It reads only the repositories listed in its configuration. The bridge
refreshes its existing Git mirrors with the configured GitHub, Forgejo or local integration. A mirror is
named `owner__repo.git` under the bridge state's `mirrors/` directory. The service verifies the full commit,
checks it out in a temporary directory and removes the directory after analysis. It caches recent analysis
in memory by repository, SHA and analyzer version, including concurrent requests for the same commit.

## Local test service

Provide a private file containing the bearer token, an absolute path to the test mirror directory, the
repository allowlist and a free test port. Start the process with `bun run serve`.

| Environment variable | Value |
| --- | --- |
| `CONTEXTPATROL_PORT` | Test port |
| `CONTEXTPATROL_HOST` | Bind address, defaults to `127.0.0.1` |
| `CONTEXTPATROL_TOKEN_FILE` | Absolute path to the token file |
| `CONTEXTPATROL_MIRRORS` | Absolute path to the test bridge's `mirrors/` |
| `CONTEXTPATROL_REPOSITORIES` | Comma-separated repository names |
| `CONTEXTPATROL_DOCS_URL` | Optional absolute http(s) URL of a Grounded Docs MCP endpoint, without credentials |

`GET /health` checks the process. The bridge's `patrol doctor` checks the authenticated `get_codebase`
and `get_documentation` tools. Keep the listener private. A token grants access to all repositories on
this listener's allowlist.

`get_documentation` calls `search_docs` on `CONTEXTPATROL_DOCS_URL` when the request names a library.
Leave that variable unset to keep the tool listed and failing closed for library lookups. Run Grounded
Docs (`arabold/docs-mcp-server`) in read-only mode. This process does not scrape or index documentation.
The URL must be reachable from this process. The same tool packs a registered commit with Repomix when
the request names a repository and a commit. That path uses the mirror snapshot. It does not clone from
the network and it does not load a Repomix config file from the repository.

## Optional Patrol deployment

Register the production host port with Infra before activation. Write
`~/.config/patrol/contextpatrol.json` with a numeric `port`, the absolute `mirrors` and `tokenFile` paths,
and a `repositories` array. An optional `docsUrl` is passed through as `CONTEXTPATROL_DOCS_URL`. Create the mirror directory and token file with private permissions. Make
the bridge's configured context secret match the token file. The deployment binds to loopback and
mounts the mirrors and token file read-only.

Run `deploy.sh install-context` on the installed Patrol. Verify `/health`, then enable the integration for
the intended repositories in the bridge config and run `patrol doctor`. Subsequent changes go through the
Patrol deploy flow. See the [Patrol deploy guide](https://github.com/patrolworks/patrol/blob/main/docs/deploy.md).

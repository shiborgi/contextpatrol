# Repository Guidance

- ContextPatrol owns only neutral code-analysis queries and reports.
- Do not add lifecycle terms, caller IDs, orchestrator state, agent identities, or deployment authority to its public protocol.
- Keep all analysis read-only, deterministic, bounded, and free of network access.
- This repository implements only Patrol Protocol 1.0; do not add compatibility modes.
- This is the first public release; there is no prior migration path or legacy runtime.
- Do not run CodePatrol automatically. Declared local executor configuration is
  operator-invoked and grants no remote authority.
- Keep changes inside this repository; AgentPatrol, CodePatrol, MemoryPatrol, and
  ModelPatrol are independently owned.
- Use syntax evidence for imports and honest diagnostics for approximations, never invented coverage.
- Measure the complete canonical response including digest and newline against maxBytes.

## Gates

- Quality: `bun run check` runs the CLI and MCP gates.
- Release: `npm run release-check`

## Layout

- CLI 1.0 and analysis: `src/`. Keep the wire format and package exports stable.
- Private MCP composition: `apps/mcp/`. The Git snapshot adapter is in `packages/mirror-git/`. `get_documentation` calls a configured Grounded Docs endpoint and does not index the web itself. The same tool packs a registered commit from that snapshot with Repomix.
- Shared MCP contract and fixture: update `patrol/contract/contextpatrol/` and sync the copies.
- Service setup, mirror access and deploy: see [operations](docs/operations.md) before operating the service.

Keep code comments and error messages in English.

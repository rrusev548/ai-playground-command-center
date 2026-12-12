# Architecture and audit · 2026-12-12

The original 15 runtime files matched the workspace-pwa subtree of 4f8b4f8. The repository root has a different runtime and identity model (TanStack, Better Auth, Neon/PGlite). No root code was ported. The old 846-line workspace script mixed rendering, calculations and requests. The current entry coordinates views and delegates auth, domain calculations, forms, reports, project details, channels, calendar, notifications, Drive, language and shared controls to src modules.

## Persistence

GET /api/workspace reads a consistent per-user record. The client fills missing collections in memory. PUT /api/workspace requires schema 2. A server reread, row preservation guard, version archive and conditional revision update prevent silent stale writes. This is a sequence of operations. Failed commits can leave an extra snapshot. Application state stays in workspace_state. workspace_versions uses user and revision keys. GET /api/backup reads a specific prior revision. No startup migration or seed job exists.

The server keeps the latest 100 changes. Restore merges rows by ID, preserves absent rows, rejects message edits and retains the current audit trail. It is not a point-in-time database replacement. Active tasks exclude templates, archived, completed and deferred rows. Progress divides completed by all non-archived non-template tasks, including deferred work. Only explicit active project status counts. Reports show current backlog plus dated completions and ledger entries for the selected period. Finance is project-scoped, never attributed to individual agents. All-day dates use Sofia calendar days and amounts are integer EUR cents.

## Interfaces

GET /api/_healthcheck is public and contains no business data. Workspace, Drive, backup, agent management and the legacy relay require AppDeploy authentication and owner role. POST /api/agents manages isolated sandboxes. POST /api/mcp verifies a dedicated Bearer grant and has no access to the owner session or ordinary workspace data. The old relay moved to POST /api/owner-relay. It stays off without configuration. Legacy manual conversations remain unchanged. See [MCP.md](MCP.md) for message storage, roles and transport.

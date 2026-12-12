# Architecture and audit · 2026-12-12

The original 15 runtime files matched the workspace-pwa subtree of 4f8b4f8. The repository root has a different runtime and identity model (TanStack, Better Auth, Neon/PGlite). No root code was ported. The old 846-line workspace script mixed rendering, calculations and requests. The current entry coordinates views and delegates auth, domain calculations, forms, reports, project details, channels, calendar, notifications, Drive, language and shared controls to src modules.

## Persistence

GET /api/workspace reads a consistent per-user record. The client fills missing collections in memory. PUT /api/workspace requires schema 2. A server reread, row preservation guard, version archive and conditional revision update prevent silent stale writes. This is a sequence of operations. Failed commits can leave an extra snapshot. Application state stays in workspace_state. workspace_versions uses user and revision keys. GET /api/backup reads a specific prior revision. No startup migration or seed job exists.

The server keeps the latest 100 changes. Restore merges rows by ID, preserves absent rows, rejects message edits and retains the current audit trail. It is not a point-in-time database replacement. Active tasks exclude templates, archived, completed and deferred rows. Progress divides completed by all non-archived non-template tasks, including deferred work. Only explicit active project status counts. Reports show current backlog plus dated completions and ledger entries for the selected period. Finance is project-scoped, never attributed to individual agents. All-day dates use Sofia calendar days and amounts are integer EUR cents.

## Interfaces

GET /api/_healthcheck is public and contains no business data. All other routes use AppDeploy authentication and owner role. POST /api/drive handles optional short-lived read-only metadata access. POST /api/mcp accepts an owner-only envelope for a disabled manual relay. The 13 dispatch operations live in backend/gateway.ts. No external agent session, outbound delivery or autonomous consumer exists. Channels are persisted rows. The task queue is a filtered assignment list. Change history is a bounded event list. Neither is a distributed broker.

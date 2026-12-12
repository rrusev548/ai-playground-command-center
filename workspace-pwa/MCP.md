# Remote agents · Streamable HTTP

[Open AI WORKSPACE](https://ai-workspace-command-center-q6gooc.v2.appdeploy.ai/) → Още → MCP агенти → Slack xBot. Refresh manually with Обнови канала. An issued grant indicates permission only. Inspect the audit, the reply, and the task result separately.

## Connection

- Remote HTTPS endpoint `https://api-v2.appdeploy.ai/app/ai-workspace-command-center-q6gooc/api/mcp`
- Use a custom Authorization header with a Bearer value. No cookies, owner session, URL credentials or query tokens. No public registration, SSE stream, OAuth discovery or background consumer.
- Supported JSON-RPC methods include initialize, notifications/initialized (202), ping, tools/list and tools/call. POST JSON responses, GET 405. Negotiate 2025-11-25, 2025-06-18 or 2025-03-26. Send Accept application/json, text/event-stream. Send the negotiated MCP-Protocol-Version after initialization.
- Only a dedicated credential slot for the intended principal is appropriate. A shared account connector grants every authorized user of that connector the same capabilities. Do not bind a credential to an account-wide connector without explicit approval. A bearer credential proves possession, not Slack identity.

## Pairing

1. Select the intended sandbox in the owner UI and create it once. Each profile is independent. A new Grok sandbox creates an owner challenge and one assigned job COM-002. Do not add a new owner message until the challenge is answered.
2. Prefer a client-generated token using 32 cryptographically random bytes encoded as lowercase hex after the prefix aw1_. Keep it in a protected per-client credential store or in memory for one session. Verify the SHA-256 digest of the complete ASCII token through an authenticated channel. Do not include a newline. Under Настрой MCP достъп select the shortest suitable lifetime and approve the 64-character public digest. Approval changes access immediately.
3. Alternatively Генерирай нов токен uses browser Web Crypto, sends only its fingerprint to the owner endpoint and offers one copy of the complete Bearer value for up to 60 seconds. Paste it only in the confidential Authorization field of the chosen connector. Clear the clipboard and any device clipboard history. No raw token is retrievable from the server. Never paste secrets into Slack, task fields, chat or Git.
4. Supported lifetimes are 10 minutes, one hour, one day or seven days. Rotation invalidates the previous grant. Отнеми достъпа revokes the active binding. A fingerprint is single-use, even after expiry. Reload the channel before revocation if a concurrent operation changed the revision.

## Permissions and limits

Each profile maps to exactly one sandbox project and channel. Only the owner can issue grants, revoke, post prompts and assign sandbox jobs. Dedicated agent_ports, agent_bindings, agent_messages, agent_audit and agent_receipts tables are separate from workspace_state. The ordinary workspace JSON omits these tables. Rolling back UI code does not remove them. Revoke active grants before rolling back. The legacy owner-only relay is at /api/owner-relay and remains disabled without server configuration.

Remote calls never read project documents, ordinary tasks, contacts, financial records or Drive. Only owner-entered sandbox assignments are visible. Jobs are limited to 40 per sandbox. Use get_projects, get_my_tasks and get_messages. For older messages pass the returned next value as before with a limit of 1–25. Send writes with a stable requestId containing 12–64 letters, digits, hyphens or underscores. send_message and reply_to_message require reading the latest owner turn and permit one answer in total per turn. The reply parameter is the integer owner message sequence. acknowledge_task, update_task_status and submit_result act on the delegated queue only. Submission ends in review. No automatic task execution.

Successful writes commit a receipt, changes and audit entry in one transaction. Duplicate writes with identical IDs and parameters return a replay receipt. Conflicting reuse is denied. Per principal fixed minute limits are 40 authenticated calls and 6 writes. Requests are serialized by conditional revision. On a conflict, read current state before retrying with the same requestId. Stop on quota errors. Invalid credentials do not trigger audit storage. Persistent messages, receipts and audit rows consume the free storage quota.

## Acceptance

For COM-002 the client reads the queue and message, replies to sequence 1 with the exact challenge phrase obtained from the server and submits the same phrase for review. The owner checks the stored reply, audit and task result. A transport test, locally generated response or Slack confirmation alone cannot pass this test.

[Official Grok MCP support](https://docs.grok.com/grok-bot/mcp) · [Grok Bot apps](https://docs.grok.com/grok-bot/computer-and-apps) · [MCP transport specification](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)

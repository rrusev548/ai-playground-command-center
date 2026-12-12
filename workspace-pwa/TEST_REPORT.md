# Test report · 2026-12-12

## Executed

- Compared all 15 initial files and all 33 final deployed source files against the corresponding Git tree content.
- Validated the original private schema 1 import outside Git using the new validator. No production write or reimport. The spreadsheet describes an initial snapshot only.
- Node tests used actual transpiled route logic with an isolated SDK fixture. Simulated 401 and 403 on all private routes, separate user keys, missing configuration, expired token record, stale concurrent writes, backup lookup, duplicate ID and bad date rejection, unsafe URL rejection, scoped agent access, revocation, deduplication, task acknowledgement, progress, cents, pending amounts, date boundaries and ICS escaping passed.
- Browser QA used Chromium 158, emulated touch and a local SDK fixture. Checked 16 views at 320, 360, 390 and 430 CSS pixels. No document overflow in 64 checks. Created and edited a project, assigned a task, completed it via Kanban, checked progress, searched escaped text, posted and replied, converted to a task, created income, downloaded ICS and JSON, previewed import, switched language, archived and restored, applied a previous version, checked unconfigured Drive and verified the only worker cache entry and offline page.
- Vite 8 test build passed. Local JS compressed size about 16.5 kB with the fixture. TypeScript checked the entry and backend using supplied SDK declarations and a role declaration. JavaScript has no exhaustive static typing.
- AppDeploy reported ready and empty smoke error lists. Browser inspected the signed-out production screen, manifest and both PNG dimensions. Historical role_required 403 was retained as expected behavior.

- Production owner sign-in succeeded. Global search showed all baseline IDs. Downloaded the live revision as JSON, validated the schema and replayed the merge in memory with no changes. The private Drive archive was re-read byte-for-byte and its unshared status checked. The authenticated Drive endpoint correctly reported missing configuration.

## Not verified

Remote writes and restore under the owner session, external OAuth, persistent third-party agent connections, real Android installation, push delivery, platform throughput and production latency. tests/tests.json contains scenarios, not proof of completion.

## Repeat locally

Use Node 24, dependencies in this directory, Python Playwright and Chromium. Run node tests/local.mjs then node tests/build-local.mjs. Start QA_SERVE=1 node tests/local.mjs and run python tests/mobile.py in the same network namespace with CHROME pointing at Chromium. Use an empty disposable fixture each run. Never deploy dist from the local fixture. AppDeploy supplies the real client and SDK.

## MCP release 1797042459798

- Node fixture checks passed for authorization, origin denial, task and channel separation, pagination, duplicate suppression, turn limits, exact challenge response, expiry and revocation. The fixture models database transactions. Browser tests passed for the new channel UI and token lifecycle alongside 64 viewport checks.
- Production returned 401 for a missing token, 401 for signed-out agent management and 405 for GET on the MCP transport. The owner created GROK-BOT-TEST. An independent temporary QA process using @modelcontextprotocol/sdk 1.32.2 negotiated initialize, notifications/initialized, tools/list (eight tools) and ping. The owner revoked the QA grant. Its first four protocol entries carry the sandbox principal label. They were diagnostic, not xBot activity. No QA client read or answered COM-002 on the live service.

### Live COM-002 · 2026-12-12

Passed with Slack xBot using a one-shot remote HTTP client and a fresh, fingerprint-approved grant restricted to GROK-BOT-TEST. The client reported HTTP 200 on initialize and tools/list, 202 on notifications/initialized and 200 on get_my_tasks, get_messages, reply_to_message and submit_result. The owner UI independently showed those seven operations in order, reply 2 linked to message 1, and the submitted job in review. The requested challenge, reply and result matched exactly. Revocation was recorded and the reply remained visible without a valid grant. No persistent shared connector or schedule was enabled.

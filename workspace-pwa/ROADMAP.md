# Release gates

1. Confirm production owner login and compare the current project, agent, bookmark and task lists with the owner's baseline. Export a private JSON and verify installation on the actual Android phone.
2. Configure and test read-only Google OAuth. Review account, callback, token expiry, wrong-account denial, folder containment and quota behavior. Consider write access only after approval and isolated tests.
3. Separate message storage from the bounded workspace document. Introduce cursor pagination, scoped identities, durable deduplication, revocable per-agent credentials, rate limits and approval queues. Validate external MCP clients in isolation before enabling any connection. Keep existing manual channels and schedules.
4. Complete translations, historical reports, structured comments and milestones, and evaluate calendar and push access without billing.

## Integration research

Remote MCP client options are documented for [Codex](https://developers.openai.com/codex/mcp/), [Claude Code](https://code.claude.com/docs/en/mcp), [Gemini CLI](https://geminicli.com/docs/tools/mcp-server/), [Cursor](https://cursor.com/docs/context/mcp) and [Manus](https://www.manus.im/features/connectors). Check available plans and mobile support separately. [ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) depends on account features. [Grok developer tools](https://docs.x.ai/developers/tools/remote-mcp) are outside the zero-cost integration scope. Higgsfield as an MCP provider does not establish support as an inbound client. DeepSeek client and scheduled external polling support remain unverified. Keep all platforms manual.

References include [MCP HTTP transport](https://modelcontextprotocol.io/specification/2025-06-18/basic/transports), [Drive scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) and [Google OAuth](https://developers.google.com/identity/protocols/oauth2/web-server).

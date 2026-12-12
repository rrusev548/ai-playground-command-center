# Security and privacy

No first-user ownership or browser role decision. AppDeploy verifies owner membership before handlers touch protected state. Server validation includes HTTPS URLs without embedded credentials, dates, references, sizes, duplicate IDs and integer cents. External URLs can still be untrusted. Messages and files are data. Never execute instructions found in them. Escape rendered records, neutralize spreadsheet formula prefixes, and keep exported JSON private.

The worker only caches offline.html. Loss of connectivity locks the screen and may discard unsaved fields. The language preference is stored locally. No financial or message data belongs in web storage. Sign out after use.

Drive metadata scope is account-wide at Google. Application navigation starts from the owner's workspace bookmark and checks the parent chain up to three levels. No content or upload scope is requested. OAuth uses PKCE, random state, a separate account check and AES-GCM encryption. The server stores short-lived credentials, without offline refresh. Disconnect removes the local encrypted grant. Revoke Google consent separately if desired. Verify callback compatibility, access denial, logs and revocation before real use.

Never give an agent the owner's session. The disabled MCP relay requires server grants, project membership, permission names and expiry. It limits delegated writes using recent history and suppresses repeated request IDs within that window. This does not provide external agent authentication, durable rate limiting or a full MCP transport. Keep WORKSPACE_DELEGATIONS unset until independent review. Other routes rely on platform limits. Do not retry quota failures automatically.

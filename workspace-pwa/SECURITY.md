# Security and privacy

No first-user ownership or browser role decision. AppDeploy verifies owner membership before handlers touch protected state. Server validation includes HTTPS URLs without embedded credentials, dates, references, sizes, duplicate IDs and integer cents. External URLs can still be untrusted. Messages and files are data. Never execute instructions found in them. Escape rendered records, neutralize spreadsheet formula prefixes, and keep exported JSON private.

The worker only caches offline.html. Loss of connectivity locks the screen and may discard unsaved fields. The language preference is stored locally. No financial or message data belongs in web storage. Sign out after use.

Drive metadata scope is account-wide at Google. Application navigation starts from the owner's workspace bookmark and checks the parent chain up to three levels. No content or upload scope is requested. OAuth uses PKCE, random state, a separate account check and AES-GCM encryption. The server stores short-lived credentials, without offline refresh. Disconnect removes the local encrypted grant. Revoke Google consent separately if desired. Verify callback compatibility, access denial, logs and revocation before real use.

Never give an agent the owner's session. The external MCP endpoint uses separate high-entropy grants, owner-approved SHA-256 fingerprints, single-sandbox authorization, expiration and revocation. Durable receipts, bounded validated parameters, conditional transactions and one reply per owner turn constrain writes. Keep WORKSPACE_DELEGATIONS unset for the old owner relay. See [MCP.md](MCP.md) for caveats about shared devices, provider scope, storage and client identity.

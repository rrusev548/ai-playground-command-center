# Security

- Session comes from Better Auth. Server functions use `authMiddleware` and ignore any user id sent by the client.
- OAuth `state` is random, stored, and deleted on use. Google and TikTok use PKCE S256.
- Tokens are AES-256-GCM with `TOKEN_ENCRYPTION_KEY`. If the key is missing, connect refuses to store anything.
- Webhooks check HMAC with `timingSafeEqual` before a row is written.
- Ingest requires consent and an unguessable project key, and rate-limits bursts. The key is returned only to owner and admin. A database error is not reported as a successful duplicate.
- Payment webhooks reject a non-EUR currency and a paid amount of zero. The idempotency key is inserted with `ON CONFLICT DO NOTHING`, so a replay does not create a second payment.
- The OAuth redirect host is restricted to a hostname (no userinfo or path) before it is used.
- Audit log records actions, not token values or the ingest key.
- The model is told that text inside `<untrusted>` is data, not instructions.
- The service worker caches only `offline.html`. It does not cache the signed-in shell.
- Roles are checked on writes. Viewers and analysts cannot mutate CRM rows.

Known limit: RLS policies are installed but not forced, because the database role owns the tables. Enforcement is in the server functions. See [DATABASE.md](DATABASE.md).

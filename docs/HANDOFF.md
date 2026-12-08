# Handoff

## Done

- Phase 1 screens and the server behind them.
- Empty states instead of sample revenue.
- SQL migration `0002_command_center.sql`.
- Docs in `docs/` and CI workflow.

## Not done

- Web Push is detected, not delivered. No VAPID sender is wired, so the app does not pretend a test push was sent.
- Meta webhooks are verified and stored, not turned into a full comment sync beyond the YouTube/Facebook poll.
- No teammate invite UI. Roles are enforced for the signed-in owner.
- No automatic publish to YouTube, Facebook, or TikTok.
- Morning report runs when Reports is opened after 08:00, not from a dedicated clock.
- Supabase Realtime was not used. The feed is a 30-second refresh.

## Keys the owner must create

See [DEPLOYMENT.md](DEPLOYMENT.md). Minimum for social sync: `TOKEN_ENCRYPTION_KEY` plus the provider’s client id and secret, and the redirect URI registered at the provider.

## Latest change

Audit fixes are in [AUDIT.md](AUDIT.md): ingest key is owner/admin only, a failed ingest is not reported as success, the payment webhook cannot insert the same payment twice, and Grok is labeled as key-present rather than connected. No social account was connected and no paid model call was made. Next priority: set `TOKEN_ENCRYPTION_KEY` and a real YouTube OAuth client, then confirm one channel sync.

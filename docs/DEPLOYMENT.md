# Deployment

Publish from the app builder. The platform injects `DATABASE_URL` and auth credentials. Do not commit a `.env` file.

`npm run build` applies `migrations/` when `DATABASE_URL` is set.

## Variables you add only when you turn a feature on

| Variable | Used for |
| --- | --- |
| `TOKEN_ENCRYPTION_KEY` | 32+ characters. Required before any OAuth token is stored. |
| `GOOGLE_OAUTH_CLIENT_ID` | YouTube Data + Analytics. Not the sign-in button. |
| `GOOGLE_OAUTH_CLIENT_SECRET` | YouTube token exchange. |
| `META_APP_ID` | Facebook Login. |
| `META_APP_SECRET` | Facebook token exchange and webhook signatures. |
| `META_WEBHOOK_VERIFY_TOKEN` | Meta webhook subscription check. |
| `TIKTOK_CLIENT_KEY` | TikTok Login Kit. |
| `TIKTOK_CLIENT_SECRET` | TikTok token exchange. |
| `PAYMENT_WEBHOOK_SECRET` | HMAC for confirmed payments. |
| `XAI_API_KEY` | Injected for Grok. Do not copy it into the client. |
| `VAPID_PUBLIC_KEY` | Future Web Push. Not active until a sender is configured. |
| `VAPID_PRIVATE_KEY` | Future Web Push. Server only. |

Redirect URI for Google, Meta, and TikTok:

`https://<your-host>/api/oauth/callback`

## Schedule

There is no always-on cron. The daily report is created once, the first time Reports is opened after 08:00 Europe/Sofia. That is intentional: an unattended job would also be the wrong place to call Grok.

## GitHub

`.github/workflows/ci.yml` runs typecheck, lint, tests, and the production build on Node 22.

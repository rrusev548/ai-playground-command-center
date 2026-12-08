# Technical audit — AI Playground Command Center

Date: 2026-12-08. Auditor: implementation pass in the app workspace. This file is written so a second model can re-check the code without trusting the UI.

No YouTube, Facebook, or TikTok account was connected. No xAI completion was requested. No payment provider was enabled.

## Verdict

The app is a real signed-in product over Postgres (Neon when `DATABASE_URL` is set, embedded PGLite otherwise). Numbers on the dashboard come from `payments`, `analytics_events`, `leads`, `messages`, and `tasks`. There is no seeded revenue, follower count, or fake “connected” social account.

What is not live: official social sync (keys missing), payment webhook (secret missing), Web Push delivery, teammate invites, automatic publishing, and a public HTTPS deploy URL from this environment.

## Stack (do not “correct” this back to the brief)

| Brief asked | Code |
| --- | --- |
| Supabase | Not used. `src/lib/db.ts` uses `pg` against Neon, or `@electric-sql/pglite` |
| Supabase Auth | Better Auth. `src/lib/auth/server.ts`, `src/routes/api/auth/$.ts`, `src/routes/login.tsx` |
| Realtime | `refetchInterval: 30_000` on the activity query in `src/components/app/home.tsx` |
| React Native | Not this repo. The UI is a mobile-first web app and a production-only service worker |

`npm run typecheck` passes. `npx eslint` on the files touched in this audit passes. `node --experimental-strip-types --test src/lib/domain/metrics.test.ts` passes (4 tests). `npm test` also runs platform template tests under `scripts/*.test.mjs`. Those assert the untouched scaffold (`VITE_AUTH_ENABLED=false`, empty `migrations/`, default OG title). They fail once auth and the product name exist. That is a scaffold check, not a product failure. Domain behavior is covered by `src/lib/domain/metrics.test.ts`.

## Pages and what the buttons do

All routes under `src/routes/_app/` require a session. A missing session renders `LoginScreen` (`src/components/app/login.tsx`), not sample data.

| Route | What is real | What is empty until the user acts |
| --- | --- | --- |
| `/` | KPI math in `src/lib/server/read.server.ts`. Revenue is `sum` of `payments.status = paid` only. Browser `purchase_completed` is stored `confirmed = false` and is not summed | Visitors, followers, views, chart, until tracking or a paid row exists |
| `/social` | CSV import writes `source_kind` `csv_import` or `manual` | No API metrics |
| `/business`, `/customers` | Same CRM. Creating a lead inserts `leads`. Status `won` with `expected_value_cents > 0` inserts `orders` + `payments` (`source = crm`) in `src/lib/server/crm.functions.ts` | Orders list until that happens |
| `/grok` | `askGrok` calls `https://api.x.ai/v1/chat/completions` only after a click, only if `XAI_API_KEY` is set, `ai_enabled` is on, and fewer than 15 `ai_usage` rows exist in 24h. `max_tokens` 700. Prompt is fenced with `<facts>` and `<untrusted>` | This audit did not send a prompt |
| `/more` | Links plus manual `createProject`. Nothing auto-creates KROIVA | — |
| `/integrations` | YouTube, Facebook, TikTok stay `disconnected` / `липсват ключове` until OAuth env exists and a token is stored. Planned providers have no button | See integrations section |
| `/content` | Saves `content_items`. Copy says automatic publishing is off | — |
| `/calendar` | Month grid from content `scheduledAt`. UTC month shift | — |
| `/tasks` | `tasks` table. Done/reopen is a real update | — |
| `/inbox` | `messages`. Website `contact_submitted` inserts one | — |
| `/reports` | Built from the same dashboard loader. Opening after 08:00 Europe/Sofia can insert the morning report. It does not call the model | — |
| `/notifications` | Rows in `notifications`. Mark-read updates them. No push send | — |
| `/settings` | `profiles` locale, theme, display name, AI toggle, DND | — |
| `/status` | Counts and last errors from the database | — |

Bottom navigation: `/`, `/social`, `/business`, `/grok`, `/more`. Header: project switch, theme, BG/EN. Theme and locale persist on `profiles`.

Checked in a mobile viewport after a fresh registration: home shows „Няма налични данни“ and „няма потвърдени плащания“. Integrations show Facebook, TikTok, and YouTube as `disconnected` with missing keys. Planned networks are labeled „не е активирана“.

## Auth and database

- Server functions use `authMiddleware`. Queries go through `membership(userId, projectId)` in `src/lib/server/access.server.ts`. The client does not choose the user id.
- Roles: write = owner, admin, editor (`WRITE_ROLES`). OAuth, disconnect, ingest-key rotation, and project create require owner or admin.
- Email/password is enabled (`src/lib/auth/email-password.ts`). Google and X buttons use the platform broker. They are real redirects, not a mocked session.
- Schema: `migrations/0001_auth.sql` (verbatim copy of `migrations/auth/0001_auth.sql`) and `migrations/0002_command_center.sql`. Text ids, no `gen_random_uuid()`.
- RLS is `ENABLE`d on a few tables and **not** `FORCE`d. The table owner bypasses it. Isolation is the membership check, not RLS. `integration_secrets` policy is `using (false)` but that also does not bind the owner role.
- Preview data is in-memory PGLite. A process restart drops it. Production with `DATABASE_URL` uses Neon and `scripts/migrate.mjs`.

## Integrations (not simulated)

Connect is `beginOAuth` → official authorize URL, or an error code:

- `encryption_missing` if `TOKEN_ENCRYPTION_KEY` is shorter than 32 characters. Tokens are not stored.
- `not_configured` if the provider client id/secret is missing.

Current preview state observed: YouTube, Facebook, TikTok `disconnected`, encryption warning visible, Grok labeled „ключът е наличен · няма извикване“ when `XAI_API_KEY` is injected by the host. That label is not a successful chat. Sync on Grok only checks that the variable is non-empty (`src/lib/server/sync.server.ts` `syncProvider`). It does not call the API.

Website becomes `connected` only after a consented ingest event is stored. Sync on website counts `analytics_events`. It does not invent visits.

Facebook page tokens are inside the encrypted secret (`pages[].token`). `publicIntegrationConfig` returns only page id and name.

### Environment variables

| Name | Used for |
| --- | --- |
| `TOKEN_ENCRYPTION_KEY` | AES-256-GCM key material (SHA-256 of the string). Required before any OAuth token is saved |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | YouTube only. Separate from the login Google button |
| `META_APP_ID`, `META_APP_SECRET` | Facebook Login + Graph |
| `META_WEBHOOK_VERIFY_TOKEN` | GET `hub.verify_token` on `/api/webhooks/meta` |
| `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | Login Kit |
| `PAYMENT_WEBHOOK_SECRET` | HMAC-SHA256 hex in `x-aip-signature` |
| `XAI_API_KEY` | Server only. Never sent to the browser bundle on purpose |
| `VAPID_*` | Not wired. Push is not sent |

Redirect URI for all three networks: `https://<host>/api/oauth/callback`.

Scopes requested in `src/lib/domain/constants.ts`:

- YouTube: `youtube.readonly`, `yt-analytics.readonly`. `yt-analytics-monetary.readonly` only if the checkbox is on.
- Facebook: `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`, `read_insights`. Not `pages_messaging`.
- TikTok: `user.info.basic`, `user.info.profile`, `user.info.stats`, `video.list`. PKCE S256. Content Posting is not implemented.

Graph version in code: `v22.0`.

## Tracking and money

`POST /api/ingest` (`src/lib/server/ingest.server.ts`, `public/sdk/aip.js`):

- CORS `*` so a site can call it. Auth is the project ingest key.
- `consent !== true` → 400 `consent_required`. The snippet ships `consent: false`.
- Unknown event name → 400. Unknown key → 404.
- Body cap 16 KB. `occurredAt` is clamped to the last 90 days through one hour ahead.
- More than 300 events in one minute for that project → 429.
- Unique `(project_id, idempotency_key)`. A unique violation returns `duplicate: true`. Any other database error returns 500 `store_failed` (previously every error was reported as success).
- `purchase_completed` from the browser sets `confirmed = false` and an activity line that says it is not revenue.

`POST /api/webhooks/payment`:

- 503 if `PAYMENT_WEBHOOK_SECRET` is unset (observed).
- HMAC compared with `timingSafeEqual` after a length check.
- Currency other than EUR → 400. Paid amount ≤ 0 → 400.
- Insert of `webhook_events` and `payments` is one statement with `ON CONFLICT DO NOTHING`. Verified on PGLite: a second call with the same idempotency key returns `accepted = 0` and does not add a second payment. A `failed` status does not insert a payment.
- Meta `POST /api/webhooks/meta` stores `signature ok` only. It does not invent comments. GET verification returns 503 when `META_WEBHOOK_VERIFY_TOKEN` is unset (observed).

## Security checks run

| Check | Result |
| --- | --- |
| Ingest without consent | 400 `consent_required` |
| Ingest with a bogus key | 404 `unknown_project` |
| Ingest with an unknown event | 400 `unknown_event` |
| Payment webhook with no secret | 503 `not_configured` |
| Meta verify with no token configured | 503 `not_configured` |
| OAuth callback with no `state` | 302 to `/integrations?result=missing_state` (no token) |
| Ingest key in `getShell` | Only if role is owner or admin |
| Page tokens in `listIntegrations` | Stripped. Ciphertext stays in `integration_secrets` |
| Service worker | `public/sw.js` caches only `/offline.html`. Registered in `shell.tsx` only when `import.meta.env.PROD` |

Residual risks, not fixed because they are structural:

- RLS is not forced. A SQL console using the owner role sees every row. The HTTP API still checks membership.
- Rate limit is per project, not per IP. Someone who already has the ingest key can send 300 events per minute.
- `x-forwarded-host` is still trusted for the OAuth redirect, after a hostname allow-pattern. On a platform that forwards the client’s header unchanged, the redirect host could be influenced. The provider will reject a redirect URI that is not registered.
- Facebook and YouTube access tokens are placed on the HTTPS query string, which is what those APIs require. Do not log outbound URLs.
- AI daily limit is counted before the call and written after success. Two parallel clicks can both pass the count. A failed HTTP call does not consume the counter.
- Grok history is the user’s own prompts. That text is instructions by design. Message bodies from the inbox are the part wrapped as untrusted.

## Mobile and PWA

- Layout is a single column, `max-w-3xl`, bottom nav, `pb-24`, safe-area padding. A 390px pass of the dashboard did not set `scrollWidth > clientWidth`.
- Document title is „AI Playground Command Center“. `theme-color` is `#0e1116`.
- Icons: `public/icon-192.png`, `public/icon-512.png`, `public/favicon.svg` all return 200.
- The install manifest is **not** those icons. The platform route `GET /__grok/manifest.webmanifest` returns `name: "Grok App"` on any host that is not `*.grok.me` (`scripts/grok-pwa-shared.mjs` `appNameFromHost`). On a published `*.grok.me` host the name becomes the subdomain slug. This file is platform code; do not fork it to hard-code a name or the scaffold tests fail.
- Service worker is production-only, navigate-fallback to `/offline.html` (200). Dev preview will not complete an install the way a production HTTPS origin will.
- No public production URL was issued here. Do not invent one.

## Performance

Dev `GET /` time-to-first-byte was about 7ms on a warm process. That is not a production benchmark. Dashboard queries use a 15s `staleTime` and invalidate `dashboard`, `activity`, and `recs` after CRM writes. There is no load test and no edge cache of private JSON.

## Fixes applied in this audit

1. `getShell` omits `ingestKey` unless the role is owner or admin. The snippet and rotate button follow that.
2. Ingest no longer treats every SQL error as a duplicate success. Payload size, timestamp, and UTM are bounded.
3. Payment webhook is idempotent under the partial unique indexes and ignores non-EUR and zero paid amounts.
4. OAuth `publicOrigin` rejects hosts that are not `hostname` or `hostname:port`.
5. Meta verify token uses `timingSafeEqual`.
6. Grok’s status line no longer reads like a connected integration when only the env key exists.

Earlier, still in the tree: lead status `won` failed on PGLite/Postgres with `could not determine data type of parameter` because nullable `coalesce` arguments were untyped. `updateLead` now casts those parameters. A won deal with a positive expected value does write revenue. Re-test after a fresh database by adding a lead with an expected EUR amount and setting „Реализирана продажба“.

## What a second auditor should open first

- `src/lib/server/read.server.ts` — KPI definitions and confidence.
- `src/lib/server/ingest.server.ts` — money path.
- `src/lib/server/crm.functions.ts` — `updateLead` won branch.
- `src/lib/server/oauth.server.ts` and `src/lib/server/sync.server.ts` — no success without HTTP 200 from the provider.
- `src/lib/server/ops.functions.ts` `askGrok` — quota and prompt fence.
- `migrations/0002_command_center.sql` — uniqueness and the RLS comment.
- `src/lib/auth/middleware.ts` — session, not a client-supplied id.

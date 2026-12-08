# Architecture

```text
Browser (PWA shell)
  -> TanStack Router screens
  -> createServerFn + authMiddleware
  -> Postgres (Neon, or embedded preview DB)
  -> official HTTP APIs (YouTube, Meta, TikTok, xAI) from the server only
```

## Projects

A user owns one workspace. Each project (AI Playground first, then KROIVA or others created by hand) has its own ingest key, integrations, leads, content, and reports. Nothing is auto-linked across projects.

Roles: `owner`, `admin`, `editor`, `analyst`, `viewer`. Writes require editor or higher. OAuth connect/disconnect requires admin or owner.

## Modules

| Area | Code |
| --- | --- |
| Shell, login, navigation | `src/components/app/` |
| Dashboard math | `src/lib/domain/metrics.ts`, `src/lib/server/read.server.ts` |
| Rule recommendations | `src/lib/domain/recommendations.ts` |
| CRM, tasks, products | `src/lib/server/crm.functions.ts` |
| OAuth + sync | `src/lib/server/oauth.server.ts`, `sync.server.ts` |
| Public ingest + webhooks | `src/routes/api/` |
| Tracking SDK | `public/sdk/aip.js` |

## Freshness labels

Social numbers are periodic or manual. The activity list says it refreshes every 30 seconds. Do not relabel that as realtime.

## AI

Grok uses `grok-4.5` through `https://api.x.ai/v1/chat/completions` on the server. The prompt includes a `<facts>` block built from the database and wraps message excerpts in `<untrusted>`. If the key is missing or the user turns AI off, the rest of the app still runs.

Daily reports include rule-based recommendations only. They do not spend the xAI key automatically.

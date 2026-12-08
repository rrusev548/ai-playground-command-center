# AI Playground Command Center

Mobile-first command center for the AI Playground business: dashboard, CRM, content, and official social integrations. Bulgarian by default, English toggle, currency EUR, timezone Europe/Sofia.

The interface does not invent statistics. Empty sources show „Няма налични данни“.

## Stack in this repository

The product brief asked for Supabase. This codebase uses the platform that actually ships here:

| Brief | This repo |
| --- | --- |
| Supabase Postgres | Neon Postgres, with an embedded Postgres fallback in local preview |
| Supabase Auth | Better Auth (Google, X, email/password) |
| Supabase Realtime | Activity feed polled every 30s and labeled as periodic |
| Edge Functions | TanStack Start server functions and HTTP routes |

Do not swap that stack without reading [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## What works without extra keys

- Sign-in, workspace, and the default AI Playground project
- Dashboard, CRM pipeline, tasks, content calendar, reports, in-app notifications
- Website tracking SDK at `/sdk/aip.js` and `POST /api/ingest`
- Integration screens that stay disconnected until a real API check succeeds

YouTube, Facebook, TikTok, payment webhooks, and Grok need server environment variables. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) and [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md).

## For the next developer or agent

- [docs/AGENTS.md](docs/AGENTS.md) — how to change this app
- [docs/HANDOFF.md](docs/HANDOFF.md) — done, open, and the next task
- [docs/TESTING.md](docs/TESTING.md)

```bash
npm run dev
npm run typecheck
npm test
npm run build
```

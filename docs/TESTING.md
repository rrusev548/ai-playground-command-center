# Testing

## Automated

- `src/lib/domain/metrics.test.ts` — revenue ignores unpaid rows, deltas, recommendations stay quiet with no data, CSV, Sofia dates.
- `npm run typecheck`
- `npm run build`

## Manual map from the brief

| Check | How |
| --- | --- |
| Register and sign in | Email form or Google/X on the lock screen |
| Sign out | Settings, when the session is not a platform gate session |
| Mobile nav | Five bottom buttons |
| No social accounts | Social and Integrations show disconnected, not zeros |
| API error / expired token | Sync writes `last_error` and status `error` |
| Project isolation | Queries require membership; a random project id is rejected |
| Duplicate webhook | Same `idempotencyKey` returns duplicate and does not double-pay |
| Missing permission | Facebook stays on page choice; TikTok video errors stay visible |
| Offline | Service worker returns `offline.html` for navigations only |
| No AI key | Grok explains that and the dashboard still opens |
| Create a lead and move it | Business screen; won with a value creates a CRM payment |
| Notifications | In-app list and per-type toggles |

Browser checks for this environment are run against the dev server and the production build before a change is called done.

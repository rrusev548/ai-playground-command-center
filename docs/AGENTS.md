# Agent rules for this product

These rules are for the Command Center codebase. They do not replace the sandbox contract in `/AGENTS.md` when you are inside the app builder.

## Do not remove working behavior

- Do not delete a working screen, server function, or migration to “clean up”.
- Do not show fake revenue, followers, or a connected badge without a successful API check or an explicitly labeled manual/CSV import.
- Do not put `XAI_API_KEY`, OAuth client secrets, or token ciphertext in client code, logs, or toasts.
- Do not call the xAI API on page load or on a timer. Calls stay on an explicit user action and under the daily cap in `AI_DAILY_LIMIT`.
- Purchases from the browser SDK stay unconfirmed. Revenue comes from `payments` (CRM win or signed webhook).

## Shape

- UI is mobile-first, one-hand, no horizontal page scroll. Bulgarian copy is the default; every new string needs an English twin via `tr(bg, en)`.
- Per-user data goes through `authMiddleware`. Scope every query with `membership(userId, projectId)`.
- New tables get a new `migrations/000N_*.sql`. Do not edit an already applied file.
- OAuth tokens go through `encryptJson` and only if `TOKEN_ENCRYPTION_KEY` is set.

## Checks before you call it done

`npm run typecheck`, `npm test`, and a real browser pass on the dev server and the production build.

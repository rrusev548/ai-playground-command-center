# HTTP API

Authenticated screens use TanStack server functions (same-origin, session cookie or preview bearer). These routes are raw HTTP:

## `POST /api/ingest`

CORS is open. Body requires `consent: true`, `ingestKey`, `name`, and `idempotencyKey`.

Allowed names: `page_view`, `session_started`, `registration_completed`, `login_completed`, `course_viewed`, `course_started`, `course_completed`, `product_viewed`, `add_to_cart`, `checkout_started`, `purchase_completed`, `payment_failed`, `contact_submitted`, `referral_clicked`.

Over 300 events per project per minute returns 429. Duplicates return `{ ok: true, duplicate: true }`.

## `POST /api/webhooks/payment`

Requires `PAYMENT_WEBHOOK_SECRET`. Header `x-aip-signature` is hex HMAC-SHA256 of the raw body.

```json
{
  "ingestKey": "…",
  "idempotencyKey": "order_123",
  "amountCents": 4900,
  "currency": "EUR",
  "status": "paid"
}
```

Without the secret the route returns 503. It never accepts an unsigned browser purchase as revenue.

## `GET|POST /api/webhooks/meta`

GET verifies `hub.verify_token` against `META_WEBHOOK_VERIFY_TOKEN`. POST checks `x-hub-signature-256` with `META_APP_SECRET` and stores a receipt. It does not invent page metrics.

## `GET /api/oauth/callback`

Google, Meta, and TikTok redirect here. State is single-use and expires in 15 minutes. Tokens are encrypted before insert.

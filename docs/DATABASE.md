# Database

Schema lives in `migrations/0001_auth.sql` (Better Auth, do not edit) and `migrations/0002_command_center.sql`.

IDs are text UUIDs generated in the app. `user_id` is text to match Better Auth.

## Isolation

Server functions check `workspace_members` before every project read or write. Row Level Security policies exist but are not forced: the application role owns the tables, and pooled connections do not keep `SET app.user_id`. Do not rely on RLS alone.

`integration_secrets` stores AES-256-GCM ciphertext. The handler never selects it into a client response.

## Money

`payments.status = 'paid'` is the only revenue source.

- `source = crm` when a lead is moved to won and has an expected value
- `source = webhook` when `POST /api/webhooks/payment` verifies `x-aip-signature`

Client `purchase_completed` events are stored with `confirmed = false` and are not summed.

## Tracking

`analytics_events` is unique on `(project_id, idempotency_key)`. The public key is `projects.ingest_key`.

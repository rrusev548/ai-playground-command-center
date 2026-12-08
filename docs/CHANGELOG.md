# Changelog

## 0.1.0

- Audit: ingest key hidden from non-admins, ingest errors no longer look like success, payment webhook is idempotent, Grok card says the key is present without claiming a call was made.
- Auth, workspace, project switcher, CRM pipeline, tasks, content, calendar, inbox, reports, notifications.
- Website ingest SDK and signed payment webhook.
- YouTube, Facebook, and TikTok connect flows that stay honest when keys or scopes are missing.
- Grok chat against live database facts, disabled cleanly without an API key.
- CRM won status records a confirmed payment; the dashboard refreshes immediately and shows confidence on KPIs that have a value.

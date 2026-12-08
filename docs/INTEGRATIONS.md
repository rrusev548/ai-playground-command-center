# Integrations

A card is `connected` only after the server calls the official API and gets a success. Missing keys show as not configured. Planned networks (Instagram, Google Analytics, Gmail, HubSpot, Shopify, Stripe, GitHub, ClickUp, Slack) have no connect button.

## Website

1. Copy the snippet from Интеграции.
2. Set `consent: true` only after a real GDPR choice.
3. Call `AIP.track("page_view")` and the other allowed names.
4. Confirm money with the payment webhook, not with `purchase_completed` in the browser.

SDK: `public/sdk/aip.js`.

## YouTube

Separate from the Google sign-in button. Create an OAuth client in Google Cloud with the Data API and Analytics API enabled.

Scopes requested:

- `https://www.googleapis.com/auth/youtube.readonly`
- `https://www.googleapis.com/auth/yt-analytics.readonly`
- `yt-analytics-monetary.readonly` only if “Поискай YouTube приходи” is checked

Redirect URI: `https://<your-host>/api/oauth/callback`

Env: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY` (32+ characters).

Revenue stays empty unless the monetary scope is granted and the channel is eligible. A 403 is stored as a limited health state, not as zero revenue disguised as fact.

Docs checked: [YouTube Data API scopes](https://developers.google.com/youtube/data/guides/authentication), [YouTube Analytics authorization](https://developers.google.com/youtube/analytics/reference).

## Facebook Page

Meta app with Facebook Login. Scopes: `pages_show_list`, `pages_read_engagement`, `pages_read_user_content`, `read_insights`.

`pages_messaging` is not requested. It needs App Review; do not scrape Messenger.

After consent the owner picks a Page. Status stays `needs_page` until a Graph call to that Page succeeds. Graph version in code: `v22.0`.

Env: `META_APP_ID`, `META_APP_SECRET`, optional `META_WEBHOOK_VERIFY_TOKEN`.

Redirect URI is the same `/api/oauth/callback`.

## TikTok

Login Kit + Display API. Scopes: `user.info.basic`, `user.info.profile`, `user.info.stats`, `video.list`.

`video.list` and stats fields need TikTok approval. If the API refuses them, the profile can still connect and the error is shown. Content Posting is not implemented.

Env: `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`.

PKCE is required. Redirect URI must be registered on the TikTok app.

Docs: [Login Kit tokens](https://developers.tiktok.com/docs/en/login-kit-manage-user-access-tokens), [Display API](https://developers.tiktok.com/docs/en/display-api-overview).

## CSV

Social → CSV import. Rows are stored as `csv_import` or `manual`, never as live API data.

```text
provider,metric,value,period_start,period_end
youtube,subscribers,120,2026-12-01,2026-12-07
```

```text
provider,title,url,views,likes,comments,shares
tiktok,Hook test,https://www.tiktok.com/@me/video/1,100,10,2,1
```

## Grok

Set nothing in the browser. The platform injects `XAI_API_KEY` on the server. The screen shows remaining daily calls (15). Turn the assistant off in Settings without uninstalling it.

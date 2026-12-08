export const TIMEZONE = "Europe/Sofia";
export const CURRENCY = "EUR";

export const LIVE_PROVIDERS = [
  "youtube",
  "facebook",
  "tiktok",
  "website",
  "grok",
] as const;

export type LiveProvider = (typeof LIVE_PROVIDERS)[number];

export const PLANNED_PROVIDERS = [
  "instagram",
  "google_analytics",
  "gmail",
  "hubspot",
  "shopify",
  "stripe",
  "github",
  "clickup",
  "slack",
] as const;

export const LEAD_STATUSES = [
  "new",
  "research",
  "qualified",
  "offer",
  "interested",
  "negotiation",
  "won",
  "lost",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const CONTENT_STATUSES = [
  "idea",
  "script",
  "production",
  "ready",
  "scheduled",
  "published",
  "analyzed",
] as const;

export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const EVENT_NAMES = [
  "page_view",
  "session_started",
  "registration_completed",
  "login_completed",
  "course_viewed",
  "course_started",
  "course_completed",
  "product_viewed",
  "add_to_cart",
  "checkout_started",
  "purchase_completed",
  "payment_failed",
  "contact_submitted",
  "referral_clicked",
] as const;

export type EventName = (typeof EVENT_NAMES)[number];

export const RANGE_KEYS = [
  "today",
  "yesterday",
  "7d",
  "30d",
  "90d",
  "custom",
] as const;

export type RangeKey = (typeof RANGE_KEYS)[number];

export const NOTIF_KEYS = [
  "purchase",
  "registration",
  "lead",
  "inquiry",
  "message",
  "popular_video",
  "activity_drop",
  "site_issue",
  "token_expired",
  "upcoming_post",
  "task",
] as const;

export type NotifKey = (typeof NOTIF_KEYS)[number];

export const WRITE_ROLES = new Set(["owner", "admin", "editor"]);
export const ADMIN_ROLES = new Set(["owner", "admin"]);

export const AI_DAILY_LIMIT = 15;

export const YOUTUBE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
];

export const YOUTUBE_MONETARY_SCOPE =
  "https://www.googleapis.com/auth/yt-analytics-monetary.readonly";

export const FACEBOOK_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_read_user_content",
  "read_insights",
];

export const TIKTOK_SCOPES = [
  "user.info.basic",
  "user.info.profile",
  "user.info.stats",
  "video.list",
];

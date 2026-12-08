import { createHash, randomBytes } from "node:crypto";
import {
  FACEBOOK_SCOPES,
  TIKTOK_SCOPES,
  YOUTUBE_MONETARY_SCOPE,
  YOUTUBE_SCOPES,
} from "@/lib/domain/constants";
import { audit, db } from "./access.server";
import { encryptionReady } from "./crypto.server";
import { storeOAuthSecret, syncProvider } from "./sync.server";

export function providerConfigured(provider: string) {
  if (provider === "youtube") {
    return Boolean(process.env.GOOGLE_OAUTH_CLIENT_ID && process.env.GOOGLE_OAUTH_CLIENT_SECRET);
  }
  if (provider === "facebook") {
    return Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET);
  }
  if (provider === "tiktok") {
    return Boolean(process.env.TIKTOK_CLIENT_KEY && process.env.TIKTOK_CLIENT_SECRET);
  }
  if (provider === "grok") return Boolean(process.env.XAI_API_KEY);
  if (provider === "website") return true;
  return false;
}

export function publicOrigin(request: Request) {
  const forwarded = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  const host = forwarded.split(",")[0]?.trim().toLowerCase() ?? "";
  const safe = /^[a-z0-9.-]+(?::\d{1,5})?$/.test(host) ? host : "";
  if (!safe) return new URL(request.url).origin;
  if (safe.startsWith("localhost") || safe.startsWith("127.0.0.1")) return `http://${safe}`;
  const protoRaw = (request.headers.get("x-forwarded-proto") ?? "https").split(",")[0]?.trim().toLowerCase();
  const proto = protoRaw === "http" || protoRaw === "https" ? protoRaw : "https";
  return `${proto}://${safe}`;
}

function challenge(verifier: string) {
  return createHash("sha256").update(verifier).digest("base64url");
}

export async function startOAuth(input: {
  request: Request;
  userId: string;
  projectId: string;
  provider: string;
  monetary?: boolean;
}) {
  if (!encryptionReady()) return { ok: false as const, code: "encryption_missing" };
  if (!providerConfigured(input.provider)) return { ok: false as const, code: "not_configured" };
  if (!["youtube", "facebook", "tiktok"].includes(input.provider)) {
    return { ok: false as const, code: "unsupported" };
  }
  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(24).toString("base64url");
  const redirectUri = `${publicOrigin(input.request)}/api/oauth/callback`;
  const sql = await db();
  await sql`
    insert into oauth_states (state, user_id, project_id, provider, verifier, redirect_uri, expires_at)
    values (
      ${state}, ${input.userId}, ${input.projectId}, ${input.provider},
      ${verifier}, ${redirectUri}, now() + interval '15 minutes'
    )
  `;
  const scopes =
    input.provider === "youtube"
      ? [...YOUTUBE_SCOPES, ...(input.monetary ? [YOUTUBE_MONETARY_SCOPE] : [])]
      : input.provider === "facebook"
        ? FACEBOOK_SCOPES
        : TIKTOK_SCOPES;
  let url = "";
  if (input.provider === "youtube") {
    const q = new URLSearchParams({
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
      redirect_uri: redirectUri,
      response_type: "code",
      scope: scopes.join(" "),
      state,
      code_challenge: challenge(verifier),
      code_challenge_method: "S256",
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "true",
    });
    url = `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
  } else if (input.provider === "facebook") {
    const q = new URLSearchParams({
      client_id: process.env.META_APP_ID ?? "",
      redirect_uri: redirectUri,
      state,
      response_type: "code",
      scope: scopes.join(","),
    });
    url = `https://www.facebook.com/v22.0/dialog/oauth?${q}`;
  } else {
    const q = new URLSearchParams({
      client_key: process.env.TIKTOK_CLIENT_KEY ?? "",
      redirect_uri: redirectUri,
      state,
      response_type: "code",
      scope: scopes.join(","),
      code_challenge: challenge(verifier),
      code_challenge_method: "S256",
    });
    url = `https://www.tiktok.com/v2/auth/authorize/?${q}`;
  }
  return { ok: true as const, url, redirectUri };
}

async function exchange(provider: string, code: string, redirectUri: string, verifier: string) {
  if (provider === "youtube") {
    const body = new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: verifier,
    });
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!res.ok) throw new Error(`google_token_${res.status}`);
    const json = (await res.json()) as {
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
      scope?: string;
    };
    return {
      accessToken: json.access_token,
      refreshToken: json.refresh_token,
      expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
      scopes: json.scope ?? "",
      pages: undefined as { id: string; name: string; token: string }[] | undefined,
    };
  }
  if (provider === "facebook") {
    const q = new URLSearchParams({
      client_id: process.env.META_APP_ID ?? "",
      client_secret: process.env.META_APP_SECRET ?? "",
      redirect_uri: redirectUri,
      code,
    });
    const short = await fetch(`https://graph.facebook.com/v22.0/oauth/access_token?${q}`);
    if (!short.ok) throw new Error(`meta_token_${short.status}`);
    const shortJson = (await short.json()) as { access_token: string };
    const longQ = new URLSearchParams({
      grant_type: "fb_exchange_token",
      client_id: process.env.META_APP_ID ?? "",
      client_secret: process.env.META_APP_SECRET ?? "",
      fb_exchange_token: shortJson.access_token,
    });
    const long = await fetch(`https://graph.facebook.com/v22.0/oauth/access_token?${longQ}`);
    const token = long.ok
      ? ((await long.json()) as { access_token: string }).access_token
      : shortJson.access_token;
    const pagesRes = await fetch(
      `https://graph.facebook.com/v22.0/me/accounts?fields=id,name,access_token&access_token=${encodeURIComponent(token)}`,
    );
    if (!pagesRes.ok) throw new Error(`meta_pages_${pagesRes.status}`);
    const pagesJson = (await pagesRes.json()) as {
      data?: { id: string; name: string; access_token: string }[];
    };
    return {
      accessToken: token,
      refreshToken: undefined,
      expiresAt: undefined,
      scopes: FACEBOOK_SCOPES.join(","),
      pages: (pagesJson.data ?? []).map((p) => ({ id: p.id, name: p.name, token: p.access_token })),
    };
  }
  const body = new URLSearchParams({
    client_key: process.env.TIKTOK_CLIENT_KEY ?? "",
    client_secret: process.env.TIKTOK_CLIENT_SECRET ?? "",
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });
  const res = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`tiktok_token_${res.status}`);
  const json = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  };
  if (!json.access_token) throw new Error(json.error_description || json.error || "tiktok_token");
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000,
    scopes: json.scope ?? TIKTOK_SCOPES.join(","),
    pages: undefined as { id: string; name: string; token: string }[] | undefined,
  };
}

export async function handleOAuthCallback(request: Request) {
  const url = new URL(request.url);
  const origin = publicOrigin(request);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");
  const back = (provider: string, result: string) =>
    Response.redirect(`${origin}/integrations?provider=${encodeURIComponent(provider)}&result=${encodeURIComponent(result)}`, 302);
  if (!state) return back("unknown", "missing_state");
  const sql = await db();
  const rows = await sql<{
    user_id: string;
    project_id: string;
    provider: string;
    verifier: string;
    redirect_uri: string;
    expires_at: unknown;
  }>`
    select user_id, project_id, provider, verifier, redirect_uri, expires_at
    from oauth_states where state = ${state}
  `;
  const saved = rows[0];
  await sql`delete from oauth_states where state = ${state}`;
  if (!saved) return back("unknown", "bad_state");
  const exp = saved.expires_at instanceof Date ? saved.expires_at : new Date(String(saved.expires_at));
  if (exp.getTime() < Date.now()) return back(saved.provider, "expired");
  if (oauthError || !code) {
    await audit(sql, saved.user_id, saved.project_id, "oauth.denied", saved.provider);
    return back(saved.provider, oauthError || "no_code");
  }
  try {
    const token = await exchange(saved.provider, code, saved.redirect_uri, saved.verifier);
    if (saved.provider === "facebook") {
      const pages = token.pages ?? [];
      await storeOAuthSecret(
        saved.project_id,
        "facebook",
        { accessToken: token.accessToken, pages },
        null,
        token.scopes,
        "needs_page",
        { pages: pages.map((p) => ({ id: p.id, name: p.name })) },
      );
      await audit(sql, saved.user_id, saved.project_id, "oauth.facebook", `${pages.length} pages`);
      return back("facebook", pages.length ? "pick_page" : "no_pages");
    }
    await storeOAuthSecret(
      saved.project_id,
      saved.provider,
      {
        accessToken: token.accessToken,
        refreshToken: token.refreshToken,
        expiresAt: token.expiresAt,
      },
      null,
      token.scopes,
      "pending",
      {},
    );
    const synced = await syncProvider(saved.project_id, saved.provider, saved.user_id);
    return back(saved.provider, synced.ok ? "connected" : synced.error || "sync_failed");
  } catch (err) {
    const message = err instanceof Error ? err.message : "oauth_failed";
    await audit(sql, saved.user_id, saved.project_id, "oauth.error", message.slice(0, 180));
    return back(saved.provider, message.slice(0, 80));
  }
}

export async function selectFacebookPage(userId: string, projectId: string, pageId: string) {
  const sql = await db();
  const rows = await sql<{ id: string; config: unknown }>`
    select id, config from integrations
    where project_id = ${projectId} and provider = 'facebook'
  `;
  const row = rows[0];
  if (!row) return { ok: false as const, code: "missing" };
  const { decryptJson } = await import("./crypto.server");
  const secretRows = await sql<{ ciphertext: string }>`
    select ciphertext from integration_secrets where integration_id = ${row.id}
  `;
  if (!secretRows[0]) return { ok: false as const, code: "not_connected" };
  const secret = decryptJson<{ pages?: { id: string; name: string; token: string }[] }>(
    secretRows[0].ciphertext,
  );
  const page = secret.pages?.find((p) => p.id === pageId);
  if (!page) return { ok: false as const, code: "no_page" };
  const probe = await fetch(
    `https://graph.facebook.com/v22.0/${encodeURIComponent(page.id)}?fields=id,name&access_token=${encodeURIComponent(page.token)}`,
  );
  if (!probe.ok) return { ok: false as const, code: `http_${probe.status}` };
  const prev = (await import("./access.server")).asObject(row.config);
  const pages = Array.isArray(prev.pages) ? prev.pages : [];
  await sql`
    update integrations
    set status = 'pending',
        account_label = ${page.name},
        config = ${JSON.stringify({ ...prev, pages, selectedPageId: page.id, selectedPageName: page.name })}::jsonb,
        updated_at = now()
    where id = ${row.id}
  `;
  const synced = await syncProvider(projectId, "facebook", userId);
  return synced.ok
    ? { ok: true as const }
    : { ok: false as const, code: synced.error ?? "sync_failed" };
}

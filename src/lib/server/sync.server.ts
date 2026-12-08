import { activity, asObject, audit, db, id, iso, notifyMembers, num } from "./access.server";
import { decryptJson, encryptJson } from "./crypto.server";

type Secret = {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  pages?: { id: string; name: string; token: string }[];
};

type SyncResult = { ok: boolean; error?: string; detail?: string };

async function integrationRow(projectId: string, provider: string) {
  const sql = await db();
  const rows = await sql<{
    id: string;
    status: string;
    config: unknown;
    scopes: string | null;
  }>`
    select i.id, i.status, i.config, i.scopes
    from integrations i
    where i.project_id = ${projectId} and i.provider = ${provider}
    limit 1
  `;
  return rows[0] ?? null;
}

async function readSecret(integrationId: string): Promise<Secret | null> {
  const sql = await db();
  const rows = await sql<{ ciphertext: string }>`
    select ciphertext from integration_secrets where integration_id = ${integrationId}
  `;
  if (!rows[0]) return null;
  return decryptJson<Secret>(rows[0].ciphertext);
}

async function writeSecret(integrationId: string, secret: Secret) {
  const sql = await db();
  const cipher = encryptJson(secret);
  await sql`
    insert into integration_secrets (integration_id, ciphertext, updated_at)
    values (${integrationId}, ${cipher}, now())
    on conflict (integration_id) do update
      set ciphertext = excluded.ciphertext, updated_at = now()
  `;
}

async function mark(
  integrationId: string,
  projectId: string,
  provider: string,
  status: string,
  health: string,
  error: string | null,
  config?: Record<string, unknown>,
) {
  const sql = await db();
  if (config) {
    await sql`
      update integrations
      set status = ${status},
          health = ${health},
          last_error = ${error},
          last_sync_at = now(),
          config = ${JSON.stringify(config)}::jsonb,
          updated_at = now()
      where id = ${integrationId}
    `;
  } else {
    await sql`
      update integrations
      set status = ${status},
          health = ${health},
          last_error = ${error},
          last_sync_at = now(),
          updated_at = now()
      where id = ${integrationId}
    `;
  }
  await sql`
    insert into sync_jobs (id, project_id, provider, status, detail, finished_at)
    values (${id()}, ${projectId}, ${provider}, ${status}, ${error}, now())
  `;
}

async function saveMetric(
  projectId: string,
  provider: string,
  metric: string,
  value: number,
  sourceKind: string,
) {
  const sql = await db();
  const today = new Date().toISOString().slice(0, 10);
  await sql`
    insert into social_metrics (id, project_id, provider, metric, value, period_start, period_end, source_kind)
    values (${id()}, ${projectId}, ${provider}, ${metric}, ${value}, ${today}, ${today}, ${sourceKind})
  `;
}

async function upsertPost(input: {
  projectId: string;
  provider: string;
  externalId: string;
  title: string;
  url: string | null;
  thumbnail: string | null;
  publishedAt: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
}) {
  const sql = await db();
  const existing = await sql<{ id: string }>`
    select id from social_posts
    where project_id = ${input.projectId}
      and provider = ${input.provider}
      and external_id = ${input.externalId}
    limit 1
  `;
  if (existing[0]) {
    await sql`
      update social_posts
      set title = ${input.title},
          url = ${input.url},
          thumbnail_url = ${input.thumbnail},
          views = ${input.views},
          likes = ${input.likes},
          comments = ${input.comments},
          shares = ${input.shares}
      where id = ${existing[0].id}
    `;
    return;
  }
  await sql`
    insert into social_posts (
      id, project_id, provider, external_id, title, url, thumbnail_url,
      published_at, views, likes, comments, shares, source_kind
    ) values (
      ${id()}, ${input.projectId}, ${input.provider}, ${input.externalId}, ${input.title},
      ${input.url}, ${input.thumbnail}, ${input.publishedAt}, ${input.views}, ${input.likes},
      ${input.comments}, ${input.shares}, 'api'
    )
  `;
}

async function rememberMessage(
  projectId: string,
  channel: string,
  externalId: string,
  author: string | null,
  body: string,
) {
  const sql = await db();
  const existing = await sql<{ id: string }>`
    select id from messages
    where project_id = ${projectId} and channel = ${channel} and external_id = ${externalId}
    limit 1
  `;
  if (existing[0]) return false;
  await sql`
    insert into messages (id, project_id, channel, external_id, author_name, body, priority)
    values (${id()}, ${projectId}, ${channel}, ${externalId}, ${author}, ${body.slice(0, 2000)}, 'normal')
  `;
  return true;
}

async function refreshGoogle(secret: Secret): Promise<Secret> {
  if (!secret.refreshToken) return secret;
  if (secret.expiresAt && secret.expiresAt - Date.now() > 60_000) return secret;
  const body = new URLSearchParams({
    client_id: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
    client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
    refresh_token: secret.refreshToken,
    grant_type: "refresh_token",
  });
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) return secret;
  const json = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!json.access_token) return secret;
  return {
    ...secret,
    accessToken: json.access_token,
    expiresAt: Date.now() + num(json.expires_in || 3600) * 1000,
  };
}

async function syncYouTube(projectId: string, userId: string): Promise<SyncResult> {
  const row = await integrationRow(projectId, "youtube");
  if (!row) return { ok: false, error: "missing" };
  const secret = await readSecret(row.id);
  if (!secret?.accessToken) return { ok: false, error: "not_connected" };
  const fresh = await refreshGoogle(secret);
  if (fresh.accessToken !== secret.accessToken || fresh.expiresAt !== secret.expiresAt) {
    await writeSecret(row.id, fresh);
  }
  const headers = { authorization: `Bearer ${fresh.accessToken}` };
  const channelRes = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true",
    { headers },
  );
  if (channelRes.status === 401) {
    await mark(row.id, projectId, "youtube", "error", "down", "Токенът е изтекъл или е отнет.");
    await notifyMembers(await db(), projectId, "token_expired", "YouTube токенът е невалиден", null);
    return { ok: false, error: "token" };
  }
  if (!channelRes.ok) {
    await mark(row.id, projectId, "youtube", "error", "down", `YouTube API ${channelRes.status}`);
    return { ok: false, error: `http_${channelRes.status}` };
  }
  const channelJson = (await channelRes.json()) as {
    items?: {
      id: string;
      snippet?: { title?: string; thumbnails?: { default?: { url?: string } } };
      statistics?: Record<string, string>;
      contentDetails?: { relatedPlaylists?: { uploads?: string } };
    }[];
  };
  const channel = channelJson.items?.[0];
  if (!channel) {
    await mark(row.id, projectId, "youtube", "error", "down", "Няма достъпен канал за този акаунт.");
    return { ok: false, error: "no_channel" };
  }
  const stats = channel.statistics ?? {};
  const sql = await db();
  await sql`
    insert into social_accounts (id, project_id, provider, external_id, name, avatar_url, updated_at)
    values (
      ${id()}, ${projectId}, 'youtube', ${channel.id},
      ${channel.snippet?.title ?? "YouTube"},
      ${channel.snippet?.thumbnails?.default?.url ?? null},
      now()
    )
    on conflict (project_id, provider) do update
      set external_id = excluded.external_id,
          name = excluded.name,
          avatar_url = excluded.avatar_url,
          updated_at = now()
  `;
  if (stats.subscriberCount) await saveMetric(projectId, "youtube", "subscribers", num(stats.subscriberCount), "api");
  if (stats.viewCount) await saveMetric(projectId, "youtube", "views", num(stats.viewCount), "api");
  if (stats.videoCount) await saveMetric(projectId, "youtube", "videos", num(stats.videoCount), "api");

  const uploads = channel.contentDetails?.relatedPlaylists?.uploads;
  if (uploads) {
    const listRes = await fetch(
      `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&maxResults=15&playlistId=${encodeURIComponent(uploads)}`,
      { headers },
    );
    if (listRes.ok) {
      const list = (await listRes.json()) as {
        items?: { contentDetails?: { videoId?: string }; snippet?: { title?: string; publishedAt?: string; thumbnails?: { medium?: { url?: string } } } }[];
      };
      const ids = (list.items ?? []).map((i) => i.contentDetails?.videoId).filter(Boolean) as string[];
      let videoStats = new Map<string, { views?: string; likes?: string; comments?: string }>();
      if (ids.length) {
        const vres = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${ids.join(",")}`,
          { headers },
        );
        if (vres.ok) {
          const vjson = (await vres.json()) as {
            items?: { id: string; statistics?: { viewCount?: string; likeCount?: string; commentCount?: string } }[];
          };
          videoStats = new Map(
            (vjson.items ?? []).map((v) => [v.id, {
              views: v.statistics?.viewCount,
              likes: v.statistics?.likeCount,
              comments: v.statistics?.commentCount,
            }]),
          );
        }
      }
      for (const item of list.items ?? []) {
        const vid = item.contentDetails?.videoId;
        if (!vid) continue;
        const st = videoStats.get(vid);
        await upsertPost({
          projectId,
          provider: "youtube",
          externalId: vid,
          title: item.snippet?.title ?? vid,
          url: `https://www.youtube.com/watch?v=${vid}`,
          thumbnail: item.snippet?.thumbnails?.medium?.url ?? null,
          publishedAt: item.snippet?.publishedAt ?? null,
          views: st?.views ? num(st.views) : null,
          likes: st?.likes ? num(st.likes) : null,
          comments: st?.comments ? num(st.comments) : null,
          shares: null,
        });
      }
    }
  }

  const commentsRes = await fetch(
    `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&allThreadsRelatedToChannelId=${encodeURIComponent(channel.id)}&maxResults=10&order=time`,
    { headers },
  );
  if (commentsRes.ok) {
    const cjson = (await commentsRes.json()) as {
      items?: { id: string; snippet?: { topLevelComment?: { snippet?: { authorDisplayName?: string; textDisplay?: string } } } }[];
    };
    for (const item of cjson.items ?? []) {
      const text = item.snippet?.topLevelComment?.snippet?.textDisplay ?? "";
      const author = item.snippet?.topLevelComment?.snippet?.authorDisplayName ?? null;
      const created = await rememberMessage(projectId, "youtube", item.id, author, text);
      if (created) {
        await notifyMembers(sql, projectId, "message", "Нов YouTube коментар", author);
      }
    }
  }

  let limited: string | null = null;
  const end = new Date();
  const start = new Date(Date.now() - 28 * 86400000);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  const analytics = await fetch(
    `https://youtubeanalytics.googleapis.com/v2/reports?ids=channel%3D%3DMINE&startDate=${fmt(start)}&endDate=${fmt(end)}&metrics=views,estimatedMinutesWatched,averageViewDuration`,
    { headers },
  );
  if (analytics.ok) {
    const aj = (await analytics.json()) as { rows?: number[][] };
    const rowA = aj.rows?.[0];
    if (rowA) {
      await saveMetric(projectId, "youtube", "views_28d", num(rowA[0]), "api");
      await saveMetric(projectId, "youtube", "watch_minutes_28d", num(rowA[1]), "api");
      await saveMetric(projectId, "youtube", "avg_view_seconds_28d", num(rowA[2]), "api");
    }
  } else {
    limited = `YouTube Analytics: ${analytics.status}. Нужен е scope yt-analytics.readonly.`;
  }

  const scopes = row.scopes ?? "";
  if (scopes.includes("yt-analytics-monetary.readonly")) {
    const money = await fetch(
      `https://youtubeanalytics.googleapis.com/v2/reports?ids=channel%3D%3DMINE&startDate=${fmt(start)}&endDate=${fmt(end)}&metrics=estimatedRevenue`,
      { headers },
    );
    if (money.ok) {
      const mj = (await money.json()) as { rows?: number[][] };
      if (mj.rows?.[0]) {
        await saveMetric(projectId, "youtube", "estimated_revenue_28d", num(mj.rows[0][0]), "api");
      }
    } else {
      limited = `Приходите не са достъпни (${money.status}).`;
    }
  }

  const prev = asObject(row.config);
  await mark(row.id, projectId, "youtube", "connected", limited ? "limited" : "ok", limited, {
    ...prev,
    channelTitle: channel.snippet?.title ?? null,
    limited,
  });
  await sql`
    update integrations set account_label = ${channel.snippet?.title ?? "YouTube"}
    where id = ${row.id}
  `;
  await activity(sql, projectId, "sync", "YouTube е обновен", channel.snippet?.title ?? null, "sync");
  await audit(sql, userId, projectId, "sync.youtube", channel.id);
  return { ok: true, detail: limited ?? undefined };
}

async function syncFacebook(projectId: string, userId: string): Promise<SyncResult> {
  const row = await integrationRow(projectId, "facebook");
  if (!row) return { ok: false, error: "missing" };
  const secret = await readSecret(row.id);
  const config = asObject(row.config);
  const pageId = config.selectedPageId ? String(config.selectedPageId) : "";
  const page = secret?.pages?.find((p) => p.id === pageId);
  if (!page?.token) {
    await mark(row.id, projectId, "facebook", secret ? "needs_page" : "disconnected", "unknown", secret ? "Избери страница." : null);
    return { ok: false, error: secret ? "no_page" : "not_connected" };
  }
  const pageRes = await fetch(
    `https://graph.facebook.com/v22.0/${encodeURIComponent(page.id)}?fields=name,followers_count,fan_count,picture{url}&access_token=${encodeURIComponent(page.token)}`,
  );
  if (!pageRes.ok) {
    const text = await pageRes.text();
    await mark(row.id, projectId, "facebook", "error", "down", `Graph ${pageRes.status}: ${text.slice(0, 180)}`);
    if (pageRes.status === 401 || pageRes.status === 190) {
      await notifyMembers(await db(), projectId, "token_expired", "Facebook токенът е невалиден", null);
    }
    return { ok: false, error: `http_${pageRes.status}` };
  }
  const pageJson = (await pageRes.json()) as {
    name?: string;
    followers_count?: number;
    fan_count?: number;
    picture?: { data?: { url?: string } };
  };
  const sql = await db();
  await sql`
    insert into social_accounts (id, project_id, provider, external_id, name, avatar_url, updated_at)
    values (${id()}, ${projectId}, 'facebook', ${page.id}, ${pageJson.name ?? page.name}, ${pageJson.picture?.data?.url ?? null}, now())
    on conflict (project_id, provider) do update
      set name = excluded.name, avatar_url = excluded.avatar_url, external_id = excluded.external_id, updated_at = now()
  `;
  if (pageJson.followers_count != null) await saveMetric(projectId, "facebook", "followers", num(pageJson.followers_count), "api");
  if (pageJson.fan_count != null) await saveMetric(projectId, "facebook", "likes", num(pageJson.fan_count), "api");

  const postsRes = await fetch(
    `https://graph.facebook.com/v22.0/${encodeURIComponent(page.id)}/published_posts?fields=message,created_time,permalink_url,full_picture,shares,reactions.summary(true).limit(0),comments.summary(true).limit(0)&limit=10&access_token=${encodeURIComponent(page.token)}`,
  );
  let limited: string | null = null;
  if (postsRes.ok) {
    const pj = (await postsRes.json()) as {
      data?: {
        id: string;
        message?: string;
        created_time?: string;
        permalink_url?: string;
        full_picture?: string;
        shares?: { count?: number };
        reactions?: { summary?: { total_count?: number } };
        comments?: { summary?: { total_count?: number } };
      }[];
    };
    for (const post of pj.data ?? []) {
      await upsertPost({
        projectId,
        provider: "facebook",
        externalId: post.id,
        title: (post.message ?? "Публикация").slice(0, 180),
        url: post.permalink_url ?? null,
        thumbnail: post.full_picture ?? null,
        publishedAt: post.created_time ?? null,
        views: null,
        likes: post.reactions?.summary?.total_count ?? null,
        comments: post.comments?.summary?.total_count ?? null,
        shares: post.shares?.count ?? null,
      });
    }
  } else {
    limited = `Публикациите не са достъпни (${postsRes.status}). Провери pages_read_engagement.`;
  }

  await mark(row.id, projectId, "facebook", "connected", limited ? "limited" : "ok", limited, {
    ...config,
    pages: Array.isArray(config.pages) ? config.pages : [],
    selectedPageId: page.id,
    selectedPageName: pageJson.name ?? page.name,
    limited,
  });
  await sql`update integrations set account_label = ${pageJson.name ?? page.name} where id = ${row.id}`;
  await activity(sql, projectId, "sync", "Facebook е обновен", pageJson.name ?? null, "sync");
  await audit(sql, userId, projectId, "sync.facebook", page.id);
  return { ok: true, detail: limited ?? undefined };
}

async function syncTikTok(projectId: string, userId: string): Promise<SyncResult> {
  const row = await integrationRow(projectId, "tiktok");
  if (!row) return { ok: false, error: "missing" };
  const secret = await readSecret(row.id);
  if (!secret?.accessToken) return { ok: false, error: "not_connected" };
  const fields = [
    "open_id",
    "avatar_url",
    "display_name",
    "bio_description",
    "profile_deep_link",
    "follower_count",
    "likes_count",
    "video_count",
  ];
  const infoRes = await fetch(
    `https://open.tiktokapis.com/v2/user/info/?fields=${fields.join(",")}`,
    { headers: { authorization: `Bearer ${secret.accessToken}` } },
  );
  if (!infoRes.ok) {
    await mark(row.id, projectId, "tiktok", "error", "down", `TikTok user info ${infoRes.status}`);
    return { ok: false, error: `http_${infoRes.status}` };
  }
  const info = (await infoRes.json()) as {
    error?: { code?: string; message?: string };
    data?: { user?: Record<string, unknown> };
  };
  if (info.error && info.error.code && info.error.code !== "ok") {
    await mark(row.id, projectId, "tiktok", "error", "down", info.error.message ?? info.error.code);
    return { ok: false, error: info.error.code };
  }
  const user = info.data?.user ?? {};
  const sql = await db();
  await sql`
    insert into social_accounts (id, project_id, provider, external_id, name, avatar_url, updated_at)
    values (
      ${id()}, ${projectId}, 'tiktok', ${String(user.open_id ?? "")},
      ${String(user.display_name ?? "TikTok")},
      ${user.avatar_url ? String(user.avatar_url) : null},
      now()
    )
    on conflict (project_id, provider) do update
      set name = excluded.name, avatar_url = excluded.avatar_url, external_id = excluded.external_id, updated_at = now()
  `;
  if (user.follower_count != null) await saveMetric(projectId, "tiktok", "followers", num(user.follower_count), "api");
  if (user.likes_count != null) await saveMetric(projectId, "tiktok", "likes", num(user.likes_count), "api");
  if (user.video_count != null) await saveMetric(projectId, "tiktok", "videos", num(user.video_count), "api");

  let limited: string | null = null;
  const videoFields = "id,title,cover_image_url,share_url,view_count,like_count,comment_count,share_count,create_time";
  const videoRes = await fetch(
    `https://open.tiktokapis.com/v2/video/list/?fields=${videoFields}`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${secret.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ max_count: 15 }),
    },
  );
  if (videoRes.ok) {
    const vj = (await videoRes.json()) as {
      error?: { code?: string; message?: string };
      data?: { videos?: Record<string, unknown>[] };
    };
    if (vj.error && vj.error.code && vj.error.code !== "ok") {
      limited = vj.error.message ?? "video.list не е одобрен за това приложение.";
    } else {
      for (const video of vj.data?.videos ?? []) {
        const vid = String(video.id ?? "");
        if (!vid) continue;
        const created = video.create_time ? new Date(num(video.create_time) * 1000).toISOString() : null;
        await upsertPost({
          projectId,
          provider: "tiktok",
          externalId: vid,
          title: String(video.title ?? "TikTok"),
          url: video.share_url ? String(video.share_url) : null,
          thumbnail: video.cover_image_url ? String(video.cover_image_url) : null,
          publishedAt: created,
          views: video.view_count == null ? null : num(video.view_count),
          likes: video.like_count == null ? null : num(video.like_count),
          comments: video.comment_count == null ? null : num(video.comment_count),
          shares: video.share_count == null ? null : num(video.share_count),
        });
      }
    }
  } else {
    limited = `Видеата не са достъпни (${videoRes.status}). Scope video.list изисква одобрение.`;
  }

  const name = String(user.display_name ?? "TikTok");
  await mark(row.id, projectId, "tiktok", "connected", limited ? "limited" : "ok", limited, {
    channelTitle: name,
    limited,
  });
  await sql`update integrations set account_label = ${name} where id = ${row.id}`;
  await activity(sql, projectId, "sync", "TikTok е обновен", name, "sync");
  await audit(sql, userId, projectId, "sync.tiktok", name);
  return { ok: true, detail: limited ?? undefined };
}

export async function syncProvider(projectId: string, provider: string, userId: string): Promise<SyncResult> {
  if (provider === "youtube") return syncYouTube(projectId, userId);
  if (provider === "facebook") return syncFacebook(projectId, userId);
  if (provider === "tiktok") return syncTikTok(projectId, userId);
  if (provider === "website") {
    const sql = await db();
    const rows = await sql<{ n: number; last: unknown }>`
      select count(*) as n, max(occurred_at) as last
      from analytics_events where project_id = ${projectId}
    `;
    const n = num(rows[0]?.n);
    const row = await integrationRow(projectId, "website");
    if (row) {
      await mark(
        row.id,
        projectId,
        "website",
        n > 0 ? "connected" : "waiting",
        n > 0 ? "ok" : "unknown",
        n > 0 ? null : "Още няма получено събитие от сайта.",
      );
    }
    return { ok: true, detail: n > 0 ? `${n} събития` : "no_events" };
  }
  if (provider === "grok") {
    const configured = Boolean(process.env.XAI_API_KEY);
    const row = await integrationRow(projectId, "grok");
    if (row) {
      await mark(
        row.id,
        projectId,
        "grok",
        configured ? "available" : "unavailable",
        configured ? "ok" : "unknown",
        configured ? null : "Липсва XAI_API_KEY на сървъра.",
      );
    }
    return { ok: configured, error: configured ? undefined : "no_ai_key" };
  }
  return { ok: false, error: "unsupported" };
}

export async function storeOAuthSecret(
  projectId: string,
  provider: string,
  secret: Secret,
  label: string | null,
  scopes: string,
  status: string,
  config: Record<string, unknown>,
) {
  const row = await integrationRow(projectId, provider);
  if (!row) throw new Error("missing integration");
  await writeSecret(row.id, secret);
  const sql = await db();
  await sql`
    update integrations
    set status = ${status},
        health = ${status === "connected" ? "ok" : "unknown"},
        scopes = ${scopes},
        account_label = ${label},
        last_error = null,
        config = ${JSON.stringify(config)}::jsonb,
        updated_at = now()
    where id = ${row.id}
  `;
  return row.id;
}

export { iso };

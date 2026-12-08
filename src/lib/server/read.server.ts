import { AI_DAILY_LIMIT } from "@/lib/domain/constants";
import type { PaymentRow, TrackEvent } from "@/lib/domain/metrics";
import {
  confidenceForPayments,
  countNamed,
  distinctSessions,
  paidCents,
  seriesByDay,
} from "@/lib/domain/metrics";
import { detectRecommendations } from "@/lib/domain/recommendations";
import { dayKey, monthRange, resolveRange, sofiaDateString } from "@/lib/domain/time";
import { activity, asObject, db, iso, membership, num } from "./access.server";

type EventRow = {
  name: string;
  occurred_at: unknown;
  session_id: string | null;
  user_ref: string | null;
  value_cents: number | null;
  confirmed: boolean;
};

function toEvents(rows: EventRow[]): TrackEvent[] {
  return rows.map((r) => ({
    name: r.name,
    day: dayKey(r.occurred_at instanceof Date ? r.occurred_at : new Date(String(r.occurred_at))),
    sessionId: r.session_id,
    userRef: r.user_ref,
    valueCents: r.value_cents == null ? null : num(r.value_cents),
    confirmed: Boolean(r.confirmed),
  }));
}

async function eventsBetween(projectId: string, start: Date, end: Date) {
  const sql = await db();
  return sql<EventRow>`
    select name, occurred_at, session_id, user_ref, value_cents, confirmed
    from analytics_events
    where project_id = ${projectId}
      and occurred_at >= ${start.toISOString()}
      and occurred_at < ${end.toISOString()}
    order by occurred_at asc
    limit 8000
  `;
}

async function paymentsBetween(projectId: string, start: Date, end: Date) {
  const sql = await db();
  const rows = await sql<{
    created_at: unknown;
    amount_cents: number;
    source: string;
    status: string;
  }>`
    select created_at, amount_cents, source, status
    from payments
    where project_id = ${projectId}
      and created_at >= ${start.toISOString()}
      and created_at < ${end.toISOString()}
  `;
  const mapped: PaymentRow[] = rows.map((r) => ({
    day: dayKey(r.created_at instanceof Date ? r.created_at : new Date(String(r.created_at))),
    amountCents: num(r.amount_cents),
    source: r.source,
    status: r.status,
  }));
  return mapped;
}

export async function loadDashboard(
  userId: string,
  projectId: string,
  rangeKey: string,
  from?: string | null,
  to?: string | null,
) {
  await membership(userId, projectId);
  const range = resolveRange(rangeKey, from, to);
  const month = monthRange();
  const sql = await db();
  const [curE, prevE, curP, prevP, monthP, ever, leadsNow, leadsPrev, unread, openTasks, followers, views] =
    await Promise.all([
      eventsBetween(projectId, range.start, range.end),
      eventsBetween(projectId, range.prevStart, range.prevEnd),
      paymentsBetween(projectId, range.start, range.end),
      paymentsBetween(projectId, range.prevStart, range.prevEnd),
      paymentsBetween(projectId, month.start, month.end),
      sql<{ n: number }>`
        select count(*) as n from analytics_events where project_id = ${projectId}
      `,
      sql<{ n: number }>`
        select count(*) as n from leads
        where project_id = ${projectId}
          and created_at >= ${range.start.toISOString()}
          and created_at < ${range.end.toISOString()}
      `,
      sql<{ n: number }>`
        select count(*) as n from leads
        where project_id = ${projectId}
          and created_at >= ${range.prevStart.toISOString()}
          and created_at < ${range.prevEnd.toISOString()}
      `,
      sql<{ n: number }>`
        select count(*) as n from messages where project_id = ${projectId} and unread = true
      `,
      sql<{ n: number }>`
        select count(*) as n from tasks where project_id = ${projectId} and status = 'open'
      `,
      sql<{ value: string; source_kind: string; synced_at: unknown }>`
        select value::text as value, source_kind, synced_at
        from social_metrics
        where project_id = ${projectId} and metric in ('subscribers', 'followers')
        order by synced_at desc
        limit 1
      `,
      sql<{ value: string; source_kind: string; synced_at: unknown }>`
        select value::text as value, source_kind, synced_at
        from social_metrics
        where project_id = ${projectId} and metric in ('views', 'impressions')
        order by synced_at desc
        limit 1
      `,
    ]);

  const events = toEvents(curE);
  const prevEvents = toEvents(prevE);
  const truncated = curE.length >= 8000;
  const tracking = num(ever[0]?.n) > 0;
  const visitors = tracking ? distinctSessions(events, "page_view") : null;
  const prevVisitors = tracking ? distinctSessions(prevEvents, "page_view") : null;
  const registrations = tracking ? countNamed(events, "registration_completed") : null;
  const prevRegistrations = tracking ? countNamed(prevEvents, "registration_completed") : null;
  const purchases = curP.some((p) => p.status === "paid")
    ? curP.filter((p) => p.status === "paid").length
    : curP.length === 0 && prevP.length === 0
      ? null
      : 0;
  const prevPurchases = prevP.some((p) => p.status === "paid")
    ? prevP.filter((p) => p.status === "paid").length
    : purchases == null
      ? null
      : 0;
  const revenue = curP.length === 0 && prevP.length === 0 ? null : paidCents(curP);
  const prevRevenue = revenue == null ? null : paidCents(prevP);
  const monthRevenue = monthP.length === 0 && revenue == null ? null : paidCents(monthP);
  const sessions = visitors;
  const confirmedPurchases = purchases;
  const conversion =
    sessions == null || sessions === 0 || confirmedPurchases == null
      ? sessions === 0
        ? 0
        : null
      : confirmedPurchases / sessions;
  const prevConversion =
    prevVisitors == null || prevVisitors === 0 || prevPurchases == null
      ? prevVisitors === 0
        ? 0
        : null
      : prevPurchases / prevVisitors;
  const active = tracking
    ? new Set(
        events
          .filter((e) => e.userRef || e.sessionId)
          .map((e) => e.userRef || e.sessionId),
      ).size
    : null;

  const revConfidence = confidenceForPayments(curP);
  const follower = followers[0];
  const view = views[0];

  const kpis = [
    {
      key: "revenue",
      value: revenue,
      previous: prevRevenue,
      unit: "eur" as const,
      source: revenue == null ? "няма потвърдени плащания" : "payments",
      confidence: revenue == null ? ("none" as const) : revConfidence,
      freshness: revenue == null ? ("none" as const) : ("periodic" as const),
    },
    {
      key: "revenueMonth",
      value: monthRevenue,
      previous: null,
      unit: "eur" as const,
      source: "payments · календарен месец",
      confidence: monthRevenue == null ? ("none" as const) : confidenceForPayments(monthP),
      freshness: monthRevenue == null ? ("none" as const) : ("periodic" as const),
    },
    {
      key: "visitors",
      value: visitors,
      previous: prevVisitors,
      unit: "count" as const,
      source: "analytics_events · page_view",
      confidence: tracking ? ("medium" as const) : ("none" as const),
      freshness: tracking ? ("periodic" as const) : ("none" as const),
    },
    {
      key: "active",
      value: active,
      previous: null,
      unit: "count" as const,
      source: "analytics_events · сесии",
      confidence: tracking ? ("medium" as const) : ("none" as const),
      freshness: tracking ? ("periodic" as const) : ("none" as const),
    },
    {
      key: "registrations",
      value: registrations,
      previous: prevRegistrations,
      unit: "count" as const,
      source: "analytics_events · registration_completed",
      confidence: tracking ? ("medium" as const) : ("none" as const),
      freshness: tracking ? ("periodic" as const) : ("none" as const),
    },
    {
      key: "purchases",
      value: purchases,
      previous: prevPurchases,
      unit: "count" as const,
      source: "payments · paid",
      confidence: purchases == null ? ("none" as const) : revConfidence === "none" ? ("medium" as const) : revConfidence,
      freshness: purchases == null ? ("none" as const) : ("periodic" as const),
    },
    {
      key: "leads",
      value: num(leadsNow[0]?.n),
      previous: num(leadsPrev[0]?.n),
      unit: "count" as const,
      source: "leads",
      confidence: "high" as const,
      freshness: "snapshot" as const,
    },
    {
      key: "conversion",
      value: conversion,
      previous: prevConversion,
      unit: "ratio" as const,
      source: "покупки / сесии с page_view",
      confidence: tracking && purchases != null ? ("medium" as const) : ("none" as const),
      freshness: tracking ? ("periodic" as const) : ("none" as const),
    },
    {
      key: "followers",
      value: follower ? num(follower.value) : null,
      previous: null,
      unit: "count" as const,
      source: follower ? `social_metrics · ${follower.source_kind}` : "няма синхронизация",
      confidence: follower ? (follower.source_kind === "api" ? ("high" as const) : ("medium" as const)) : ("none" as const),
      freshness: follower ? (follower.source_kind === "api" ? ("periodic" as const) : ("manual" as const)) : ("none" as const),
      syncedAt: follower ? iso(follower.synced_at) : null,
    },
    {
      key: "views",
      value: view ? num(view.value) : null,
      previous: null,
      unit: "count" as const,
      source: view ? `social_metrics · ${view.source_kind}` : "няма синхронизация",
      confidence: view ? ("medium" as const) : ("none" as const),
      freshness: view ? (view.source_kind === "api" ? ("periodic" as const) : ("manual" as const)) : ("none" as const),
      syncedAt: view ? iso(view.synced_at) : null,
    },
    {
      key: "messages",
      value: num(unread[0]?.n),
      previous: null,
      unit: "count" as const,
      source: "messages · непрочетени",
      confidence: "high" as const,
      freshness: "snapshot" as const,
    },
    {
      key: "tasks",
      value: num(openTasks[0]?.n),
      previous: null,
      unit: "count" as const,
      source: "tasks · отворени",
      confidence: "high" as const,
      freshness: "snapshot" as const,
    },
  ];

  const chart = tracking || curP.length > 0 ? seriesByDay(range.days, events, curP) : [];
  const lastEvent = await sql<{ occurred_at: unknown }>`
    select occurred_at from analytics_events
    where project_id = ${projectId}
    order by occurred_at desc
    limit 1
  `;

  return {
    range: {
      key: rangeKey,
      start: range.start.toISOString(),
      end: range.end.toISOString(),
      days: range.days,
    },
    truncated,
    tracking,
    kpis,
    chart,
    lastEventAt: lastEvent[0] ? iso(lastEvent[0].occurred_at) : null,
    generatedAt: new Date().toISOString(),
  };
}

export async function loadRecommendations(userId: string, projectId: string) {
  await membership(userId, projectId);
  const sql = await db();
  const dash = await loadDashboard(userId, projectId, "7d");
  const byKey = Object.fromEntries(dash.kpis.map((k) => [k.key, k]));
  const stale = await sql<{ id: string; name: string }>`
    select id, name from leads
    where project_id = ${projectId}
      and status = 'new'
      and created_at < now() - interval '48 hours'
    order by created_at asc
    limit 5
  `;
  const overdue = await sql<{ id: string; title: string }>`
    select id, title from tasks
    where project_id = ${projectId}
      and status = 'open'
      and due_at is not null
      and due_at < now()
    limit 5
  `;
  const broken = await sql<{ provider: string; last_error: string | null }>`
    select provider, last_error from integrations
    where project_id = ${projectId} and status = 'error'
  `;
  const posts = await sql<{ title: string; views: number | null }>`
    select title, views from social_posts
    where project_id = ${projectId} and views is not null
    order by views desc
    limit 12
  `;
  const viewVals = posts.map((p) => num(p.views)).filter((n) => n > 0);
  const median = viewVals.length
    ? [...viewVals].sort((a, b) => a - b)[Math.floor(viewVals.length / 2)]
    : 0;
  const hot = posts
    .filter((p) => num(p.views) > 0 && num(p.views) >= median * 2 && num(p.views) >= 1 && viewVals.length >= 3)
    .slice(0, 2)
    .map((p) => ({ title: p.title, views: num(p.views) }));
  const last = dash.lastEventAt ? new Date(dash.lastEventAt).getTime() : 0;
  const silent = dash.tracking && last > 0 && Date.now() - last > 48 * 3600 * 1000;
  const found = detectRecommendations({
    today: sofiaDateString(),
    visits: byKey.visitors?.value ?? null,
    prevVisits: byKey.visitors?.previous ?? null,
    revenueCents: byKey.revenue?.value ?? null,
    prevRevenueCents: byKey.revenue?.previous ?? null,
    staleLeadIds: stale,
    overdueTasks: overdue,
    brokenIntegrations: broken.map((b) => ({
      provider: b.provider,
      error: b.last_error ?? "",
    })),
    trackingSilent: silent,
    hotPosts: hot,
  });
  const dismissed = await sql<{ fingerprint: string; status: string }>`
    select fingerprint, status from ai_recommendations where project_id = ${projectId}
  `;
  const skip = new Set(
    dismissed.filter((d) => d.status === "dismissed" || d.status === "task").map((d) => d.fingerprint),
  );
  for (const rec of found) {
    if (skip.has(rec.fingerprint)) continue;
    await sql`
      insert into ai_recommendations (id, project_id, fingerprint, title, body, source, priority, status)
      values (${crypto.randomUUID()}, ${projectId}, ${rec.fingerprint}, ${rec.title}, ${rec.body}, ${rec.source}, ${rec.priority}, 'open')
      on conflict (project_id, fingerprint) do update
        set title = excluded.title, body = excluded.body, priority = excluded.priority
    `;
  }
  const open = await sql<{
    id: string;
    fingerprint: string;
    title: string;
    body: string;
    source: string;
    priority: string;
  }>`
    select id, fingerprint, title, body, source, priority
    from ai_recommendations
    where project_id = ${projectId} and status = 'open'
    order by created_at desc
    limit 12
  `;
  const visible = open.filter((row) => found.some((f) => f.fingerprint === row.fingerprint));
  return visible.map((row) => ({
    ...row,
    taskTitle: found.find((f) => f.fingerprint === row.fingerprint)?.taskTitle ?? row.title,
  }));
}

export async function buildReportBody(userId: string, projectId: string, kind: "daily" | "weekly" | "monthly") {
  const key = kind === "daily" ? "yesterday" : kind === "weekly" ? "7d" : "30d";
  const dash = await loadDashboard(userId, projectId, key);
  const recs = await loadRecommendations(userId, projectId);
  const sql = await db();
  const tasks = await sql<{ title: string }>`
    select title from tasks
    where project_id = ${projectId} and status = 'open'
    order by due_at nulls last, created_at asc
    limit 3
  `;
  const best = await sql<{ title: string; views: number | null; provider: string }>`
    select title, views, provider from social_posts
    where project_id = ${projectId}
    order by views desc nulls last
    limit 1
  `;
  const unread = await sql<{ n: number }>`
    select count(*) as n from messages where project_id = ${projectId} and unread = true
  `;
  return {
    generatedAt: new Date().toISOString(),
    note: "Локалните препоръки не викат платен AI. Резюме от Grok се пуска само ръчно.",
    kpis: dash.kpis,
    chart: dash.chart,
    tasks: tasks.map((t) => t.title),
    bestPost: best[0]
      ? { title: best[0].title, views: best[0].views == null ? null : num(best[0].views), provider: best[0].provider }
      : null,
    unread: num(unread[0]?.n),
    recommendations: recs.slice(0, 5).map((r) => ({ title: r.title, body: r.body, source: r.source })),
    aiSummary: null as string | null,
  };
}

export async function ensureMorningReport(userId: string, projectId: string) {
  const { sofiaHour } = await import("@/lib/domain/time");
  if (sofiaHour() < 8) return null;
  const period = sofiaDateString();
  const sql = await db();
  const existing = await sql<{ id: string }>`
    select id from reports
    where project_id = ${projectId} and kind = 'daily' and period_key = ${period}
  `;
  if (existing[0]) return existing[0].id;
  const body = await buildReportBody(userId, projectId, "daily");
  const reportId = crypto.randomUUID();
  await sql`
    insert into reports (id, project_id, kind, period_key, title, body)
    values (
      ${reportId},
      ${projectId},
      'daily',
      ${period},
      ${"Дневен отчет"},
      ${JSON.stringify(body)}::jsonb
    )
    on conflict (project_id, kind, period_key) do nothing
  `;
  await activity(sql, projectId, "report", "Дневен отчет", period, "internal");
  return reportId;
}

export function aiLimit() {
  return AI_DAILY_LIMIT;
}

export function publicIntegrationConfig(provider: string, config: unknown) {
  const c = asObject(config);
  if (provider === "facebook") {
    const pages = Array.isArray(c.pages) ? c.pages : [];
    return {
      pages: pages.map((p) => {
        const row = asObject(p);
        return { id: String(row.id ?? ""), name: String(row.name ?? "") };
      }),
      selectedPageId: c.selectedPageId ? String(c.selectedPageId) : null,
      selectedPageName: c.selectedPageName ? String(c.selectedPageName) : null,
    };
  }
  if (provider === "website") return {};
  return {
    channelTitle: c.channelTitle ? String(c.channelTitle) : null,
    monetary: c.monetary === true,
    limited: c.limited ? String(c.limited) : null,
  };
}

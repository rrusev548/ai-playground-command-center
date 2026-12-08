import { EVENT_NAMES, type EventName } from "@/lib/domain/constants";
import { timingSafeEqual } from "node:crypto";
import { activity, db, id, notifyMembers, num } from "./access.server";

const ALLOWED = new Set<string>(EVENT_NAMES);

function isUniqueViolation(err: unknown) {
  const code = err && typeof err === "object" && "code" in err ? String((err as { code: unknown }).code) : "";
  if (code === "23505") return true;
  const message = err instanceof Error ? err.message : String(err);
  return /duplicate key|unique constraint|already exists/i.test(message);
}

function clampOccurred(raw: string | undefined) {
  const now = Date.now();
  const parsed = raw ? new Date(raw) : new Date(now);
  const t = Number.isNaN(parsed.getTime()) ? now : parsed.getTime();
  const min = now - 90 * 24 * 60 * 60 * 1000;
  const max = now + 60 * 60 * 1000;
  return new Date(Math.min(max, Math.max(min, t))).toISOString();
}

function safeUtm(input: Record<string, string> | undefined) {
  const out: Record<string, string> = {};
  if (!input || typeof input !== "object") return out;
  for (const [key, value] of Object.entries(input).slice(0, 8)) {
    if (typeof value !== "string") continue;
    out[key.slice(0, 40)] = value.slice(0, 120);
  }
  return out;
}

function tokensEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length || left.length === 0) return false;
  return timingSafeEqual(left, right);
}

function cors(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json",
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "content-type",
      "access-control-allow-methods": "POST, OPTIONS",
    },
  });
}

type IngestBody = {
  ingestKey?: string;
  name?: string;
  idempotencyKey?: string;
  occurredAt?: string;
  sessionId?: string;
  visitorId?: string;
  userRef?: string;
  page?: string;
  source?: string;
  utm?: Record<string, string>;
  valueCents?: number;
  currency?: string;
  consent?: boolean;
};

export function ingestOptions() {
  return cors({ ok: true });
}

export async function handleIngest(request: Request) {
  const raw = await request.text();
  if (raw.length > 16_000) return cors({ ok: false, error: "too_large" }, 413);
  let body: IngestBody;
  try {
    body = JSON.parse(raw) as IngestBody;
  } catch {
    return cors({ ok: false, error: "invalid_json" }, 400);
  }
  if (body.consent !== true) return cors({ ok: false, error: "consent_required" }, 400);
  const name = String(body.name ?? "");
  if (!ALLOWED.has(name)) return cors({ ok: false, error: "unknown_event" }, 400);
  const key = String(body.ingestKey ?? "");
  const idem = String(body.idempotencyKey ?? "").slice(0, 120);
  if (!key || !idem) return cors({ ok: false, error: "missing_key" }, 400);
  const sql = await db();
  const projects = await sql<{ id: string }>`
    select id from projects where ingest_key = ${key} limit 1
  `;
  const project = projects[0];
  if (!project) return cors({ ok: false, error: "unknown_project" }, 404);
  const recent = await sql<{ n: number }>`
    select count(*) as n from analytics_events
    where project_id = ${project.id} and created_at > now() - interval '1 minute'
  `;
  if (num(recent[0]?.n) > 300) return cors({ ok: false, error: "rate_limited" }, 429);
  const occurredAt = clampOccurred(body.occurredAt);
  const confirmed = false;
  try {
    await sql`
      insert into analytics_events (
        id, project_id, idempotency_key, name, occurred_at, session_id, visitor_id,
        user_ref, page, source, utm, value_cents, currency, confirmed, payload
      ) values (
        ${id()}, ${project.id}, ${idem}, ${name}, ${occurredAt},
        ${body.sessionId?.slice(0, 80) ?? null},
        ${body.visitorId?.slice(0, 80) ?? null},
        ${body.userRef?.slice(0, 80) ?? null},
        ${body.page?.slice(0, 300) ?? null},
        ${body.source?.slice(0, 300) ?? null},
        ${JSON.stringify(safeUtm(body.utm))}::jsonb,
        ${name === "purchase_completed" || name === "payment_failed" ? num(body.valueCents) : null},
        ${body.currency === "EUR" ? "EUR" : body.currency ? String(body.currency).slice(0, 8) : "EUR"},
        ${confirmed},
        ${"{}"}::jsonb
      )
    `;
  } catch (err) {
    if (isUniqueViolation(err)) return cors({ ok: true, duplicate: true });
    console.error("[ingest] store failed");
    return cors({ ok: false, error: "store_failed" }, 500);
  }
  await sql`
    update integrations
    set status = 'connected', health = 'ok', last_sync_at = now(), last_error = null, updated_at = now()
    where project_id = ${project.id} and provider = 'website'
  `;
  if (name === "registration_completed") {
    await activity(sql, project.id, "registration", "Нова регистрация", body.page ?? null, "tracking");
    await notifyMembers(sql, project.id, "registration", "Нова регистрация", body.page ?? null);
  } else if (name === "contact_submitted") {
    await sql`
      insert into messages (id, project_id, channel, external_id, author_name, body)
      values (
        ${id()}, ${project.id}, 'website', ${idem},
        ${body.userRef?.slice(0, 80) ?? null},
        ${`Запитване от ${body.page ?? "сайта"}`}
      )
    `;
    await activity(sql, project.id, "inquiry", "Запитване от сайта", body.page ?? null, "tracking");
    await notifyMembers(sql, project.id, "inquiry", "Ново запитване от сайта", body.page ?? null);
  } else if (name === "purchase_completed") {
    await activity(
      sql,
      project.id,
      "purchase_unconfirmed",
      "Непотвърдено събитие за покупка",
      "Брои се като приход само след webhook от плащането.",
      "tracking",
    );
  }
  return cors({ ok: true, duplicate: false, event: name as EventName });
}

export async function handlePaymentWebhook(request: Request) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) {
    return Response.json({ ok: false, error: "not_configured" }, { status: 503 });
  }
  const raw = await request.text();
  if (raw.length > 32_000) return Response.json({ ok: false, error: "too_large" }, { status: 413 });
  const signature = request.headers.get("x-aip-signature") ?? "";
  const { createHmac, timingSafeEqual } = await import("node:crypto");
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return Response.json({ ok: false, error: "bad_signature" }, { status: 401 });
  }
  let body: {
    ingestKey?: string;
    idempotencyKey?: string;
    amountCents?: number;
    currency?: string;
    status?: string;
    title?: string;
  };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return Response.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }
  if (body.currency && body.currency.toUpperCase() !== "EUR") {
    return Response.json({ ok: false, error: "unsupported_currency" }, { status: 400 });
  }
  const status = body.status === "paid" ? "paid" : "failed";
  const amount = Math.max(0, Math.round(num(body.amountCents)));
  if (status === "paid" && amount <= 0) {
    return Response.json({ ok: false, error: "invalid_amount" }, { status: 400 });
  }
  const external = String(body.idempotencyKey ?? "").slice(0, 120);
  if (!external) return Response.json({ ok: false, error: "missing_key" }, { status: 400 });
  const sql = await db();
  const projects = await sql<{ id: string }>`
    select id from projects where ingest_key = ${String(body.ingestKey ?? "")} limit 1
  `;
  if (!projects[0]) return Response.json({ ok: false, error: "unknown_project" }, { status: 404 });
  const projectId = projects[0].id;
  const accepted = await sql<{ accepted: number }>`
    with wh as (
      insert into webhook_events (id, project_id, provider, idempotency_key, status, detail)
      values (${id()}, ${projectId}, 'payment', ${external}, ${status}, 'signed')
      on conflict (provider, idempotency_key) where idempotency_key is not null do nothing
      returning id
    ),
    pay as (
      insert into payments (id, project_id, amount_cents, currency, status, source, external_id)
      select ${id()}, ${projectId}, ${amount}, 'EUR', 'paid', 'webhook', ${external}
      where exists (select 1 from wh) and ${status}::text = 'paid'
      on conflict (project_id, external_id) where external_id is not null do nothing
      returning id
    )
    select (select count(*) from wh) as accepted
  `;
  if (num(accepted[0]?.accepted) === 0) return Response.json({ ok: true, duplicate: true });
  if (status === "paid") {
    await activity(sql, projectId, "purchase", "Потвърдена покупка", `${(amount / 100).toFixed(2)} EUR`, "webhook");
    await notifyMembers(sql, projectId, "purchase", "Нова покупка", `${(amount / 100).toFixed(2)} EUR`);
  } else {
    await activity(sql, projectId, "payment_failed", "Неуспешно плащане", external, "webhook");
  }
  await sql`
    insert into analytics_events (
      id, project_id, idempotency_key, name, occurred_at, confirmed, value_cents, currency, utm, payload
    ) values (
      ${id()}, ${projectId}, ${`wh:${external}`},
      ${status === "paid" ? "purchase_completed" : "payment_failed"},
      now(), true, ${amount}, 'EUR', '{}'::jsonb, '{}'::jsonb
    )
    on conflict (project_id, idempotency_key) do nothing
  `;
  return Response.json({ ok: true, duplicate: false });
}

export async function handleMetaWebhook(request: Request) {
  const url = new URL(request.url);
  if (request.method === "GET") {
    const mode = url.searchParams.get("hub.mode");
    const token = url.searchParams.get("hub.verify_token");
    const challenge = url.searchParams.get("hub.challenge");
    const expected = process.env.META_WEBHOOK_VERIFY_TOKEN;
    if (!expected) return new Response("not_configured", { status: 503 });
    if (mode === "subscribe" && token && tokensEqual(token, expected) && challenge) {
      return new Response(challenge, { status: 200 });
    }
    return new Response("forbidden", { status: 403 });
  }
  const secret = process.env.META_APP_SECRET;
  const raw = await request.text();
  if (raw.length > 64_000) return Response.json({ ok: false, error: "too_large" }, { status: 413 });
  if (!secret) return Response.json({ ok: false, error: "not_configured" }, { status: 503 });
  const { createHmac, timingSafeEqual } = await import("node:crypto");
  const expected = `sha256=${createHmac("sha256", secret).update(raw).digest("hex")}`;
  const got = request.headers.get("x-hub-signature-256") ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return Response.json({ ok: false, error: "bad_signature" }, { status: 401 });
  }
  const sql = await db();
  await sql`
    insert into webhook_events (id, provider, status, detail)
    values (${id()}, 'meta', 'received', ${"signature ok"})
  `;
  return Response.json({ ok: true });
}

import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { LEAD_STATUSES, type LeadStatus } from "@/lib/domain/constants";
import { rowsToObjects, parseCsv } from "@/lib/domain/csv";

function statusOf(value: string): LeadStatus {
  return (LEAD_STATUSES as readonly string[]).includes(value) ? (value as LeadStatus) : "new";
}

export const listPipeline = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: { projectId: string }) => input)
  .handler(async ({ context, data }) => {
    const { db, iso, membership, num } = await import("./access.server");
    await membership(context.userId, data.projectId);
    const sql = await db();
    const leads = await sql<{
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      source: string | null;
      status: string;
      expected_value_cents: number | null;
      score: number | null;
      score_note: string | null;
      score_source: string | null;
      next_action: string | null;
      next_action_at: unknown;
      created_at: unknown;
    }>`
      select id, name, email, phone, source, status, expected_value_cents, score, score_note,
             score_source, next_action, next_action_at, created_at
      from leads where project_id = ${data.projectId}
      order by updated_at desc
      limit 300
    `;
    const products = await sql<{ id: string; name: string; price_cents: number; active: boolean }>`
      select id, name, price_cents, active from products
      where project_id = ${data.projectId}
      order by created_at desc
    `;
    const orders = await sql<{
      id: string;
      title: string;
      amount_cents: number;
      status: string;
      created_at: unknown;
      source: string | null;
    }>`
      select o.id, o.title, o.amount_cents, o.status, o.created_at, p.source
      from orders o
      left join payments p on p.order_id = o.id
      where o.project_id = ${data.projectId}
      order by o.created_at desc
      limit 40
    `;
    return {
      leads: leads.map((l) => ({
        id: l.id,
        name: l.name,
        email: l.email,
        phone: l.phone,
        source: l.source,
        status: l.status,
        expectedValueCents: l.expected_value_cents == null ? null : num(l.expected_value_cents),
        score: l.score == null ? null : num(l.score),
        scoreNote: l.score_note,
        scoreSource: l.score_source,
        nextAction: l.next_action,
        nextActionAt: iso(l.next_action_at),
        createdAt: iso(l.created_at),
      })),
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        priceCents: num(p.price_cents),
        active: p.active,
      })),
      orders: orders.map((o) => ({
        id: o.id,
        title: o.title,
        amountCents: num(o.amount_cents),
        status: o.status,
        createdAt: iso(o.created_at),
        source: o.source,
      })),
    };
  });

export const createLead = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: {
    projectId: string;
    name: string;
    email?: string;
    phone?: string;
    source?: string;
    expectedValueCents?: number | null;
    nextAction?: string;
  }) => input)
  .handler(async ({ context, data }) => {
    const { activity, assertWrite, audit, db, id, membership, notifyMembers } = await import("./access.server");
    const member = await membership(context.userId, data.projectId);
    assertWrite(member.role);
    const name = data.name.trim().slice(0, 120);
    if (name.length < 2) throw new Error("Името е задължително.");
    const sql = await db();
    const leadId = id();
    await sql`
      insert into leads (id, project_id, name, email, phone, source, expected_value_cents, next_action)
      values (
        ${leadId}, ${data.projectId}, ${name},
        ${data.email?.trim().slice(0, 160) || null},
        ${data.phone?.trim().slice(0, 40) || null},
        ${data.source?.trim().slice(0, 80) || null},
        ${data.expectedValueCents == null ? null : Math.round(data.expectedValueCents)},
        ${data.nextAction?.trim().slice(0, 180) || null}
      )
    `;
    await activity(sql, data.projectId, "lead", "Нов потенциален клиент", name, "internal");
    await notifyMembers(sql, data.projectId, "lead", "Нов потенциален клиент", name);
    await audit(sql, context.userId, data.projectId, "lead.create", name);
    return { ok: true as const, id: leadId };
  });

export const updateLead = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: {
    projectId: string;
    leadId: string;
    status?: string;
    expectedValueCents?: number | null;
    score?: number | null;
    scoreNote?: string;
    nextAction?: string;
    note?: string;
  }) => input)
  .handler(async ({ context, data }) => {
    const { activity, assertWrite, audit, db, id, membership, notifyMembers, num } = await import("./access.server");
    const member = await membership(context.userId, data.projectId);
    assertWrite(member.role);
    const sql = await db();
    const rows = await sql<{ id: string; name: string; status: string; expected_value_cents: number | null }>`
      select id, name, status, expected_value_cents from leads
      where id = ${data.leadId} and project_id = ${data.projectId}
    `;
    const lead = rows[0];
    if (!lead) throw new Error("Клиентът не е намерен.");
    const status = data.status ? statusOf(data.status) : lead.status;
    const value = data.expectedValueCents === undefined
      ? lead.expected_value_cents
      : data.expectedValueCents == null
        ? null
        : Math.round(data.expectedValueCents);
    const score = data.score === undefined ? undefined : data.score == null ? null : Math.max(0, Math.min(100, Math.round(data.score)));
    await sql`
      update leads set
        status = ${status},
        expected_value_cents = ${value}::int,
        score = coalesce(${score === undefined ? null : score}::int, score),
        score_note = coalesce(${data.scoreNote?.slice(0, 400) ?? null}::text, score_note),
        score_source = case when ${score === undefined ? null : "manual"}::text is null then score_source else 'manual' end,
        next_action = coalesce(${data.nextAction?.slice(0, 180) ?? null}::text, next_action),
        updated_at = now()
      where id = ${lead.id}
    `;
    if (data.note?.trim()) {
      await sql`
        insert into lead_notes (id, lead_id, project_id, author_id, body)
        values (${id()}, ${lead.id}, ${data.projectId}, ${context.userId}, ${data.note.trim().slice(0, 2000)})
      `;
    }
    if (status === "won" && lead.status !== "won") {
      const cents = num(value);
      if (cents > 0) {
        const existing = await sql<{ id: string }>`select id from orders where lead_id = ${lead.id} limit 1`;
        if (!existing[0]) {
          const orderId = id();
          await sql`
            insert into orders (id, project_id, lead_id, title, amount_cents, status)
            values (${orderId}, ${data.projectId}, ${lead.id}, ${lead.name}, ${cents}, 'paid')
          `;
          await sql`
            insert into payments (id, project_id, order_id, amount_cents, currency, status, source, external_id)
            values (${id()}, ${data.projectId}, ${orderId}, ${cents}, 'EUR', 'paid', 'crm', ${`lead:${lead.id}`})
          `;
          await activity(sql, data.projectId, "sale", "Реализирана продажба", lead.name, "manual");
          await notifyMembers(sql, data.projectId, "purchase", "Продажба от CRM", lead.name);
        }
      }
    }
    await audit(sql, context.userId, data.projectId, "lead.update", `${lead.name}:${status}`);
    return { ok: true as const };
  });

export const importLeads = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { projectId: string; csv: string }) => input)
  .handler(async ({ context, data }) => {
    const { assertWrite, audit, db, id, membership } = await import("./access.server");
    const member = await membership(context.userId, data.projectId);
    assertWrite(member.role);
    if (data.csv.length > 200_000) throw new Error("Файлът е твърде голям.");
    const objects = rowsToObjects(parseCsv(data.csv));
    const sql = await db();
    let count = 0;
    for (const row of objects.slice(0, 200)) {
      const name = (row.name || row.име || "").trim();
      if (name.length < 2) continue;
      await sql`
        insert into leads (id, project_id, name, email, phone, source)
        values (
          ${id()}, ${data.projectId}, ${name.slice(0, 120)},
          ${(row.email || "").slice(0, 160) || null},
          ${(row.phone || row.телефон || "").slice(0, 40) || null},
          ${(row.source || row.източник || "csv").slice(0, 80)}
        )
      `;
      count += 1;
    }
    await audit(sql, context.userId, data.projectId, "lead.import", String(count));
    return { ok: true as const, count };
  });

export const listLeadNotes = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: { projectId: string; leadId: string }) => input)
  .handler(async ({ context, data }) => {
    const { db, iso, membership } = await import("./access.server");
    await membership(context.userId, data.projectId);
    const sql = await db();
    const notes = await sql<{ id: string; body: string; created_at: unknown }>`
      select id, body, created_at from lead_notes
      where lead_id = ${data.leadId} and project_id = ${data.projectId}
      order by created_at desc
    `;
    return notes.map((n) => ({ id: n.id, body: n.body, createdAt: iso(n.created_at) }));
  });

export const saveProduct = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { projectId: string; name: string; priceCents: number }) => input)
  .handler(async ({ context, data }) => {
    const { assertWrite, db, id, membership } = await import("./access.server");
    const member = await membership(context.userId, data.projectId);
    assertWrite(member.role);
    const name = data.name.trim().slice(0, 120);
    if (name.length < 2) throw new Error("Името е задължително.");
    const sql = await db();
    await sql`
      insert into products (id, project_id, name, price_cents)
      values (${id()}, ${data.projectId}, ${name}, ${Math.max(0, Math.round(data.priceCents))})
    `;
    return { ok: true as const };
  });

export const listTasks = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator((input: { projectId: string }) => input)
  .handler(async ({ context, data }) => {
    const { db, iso, membership } = await import("./access.server");
    await membership(context.userId, data.projectId);
    const sql = await db();
    const rows = await sql<{
      id: string;
      title: string;
      detail: string | null;
      status: string;
      due_at: unknown;
    }>`
      select id, title, detail, status, due_at from tasks
      where project_id = ${data.projectId}
      order by status asc, due_at nulls last, created_at desc
    `;
    return rows.map((t) => ({
      id: t.id,
      title: t.title,
      detail: t.detail,
      status: t.status,
      dueAt: iso(t.due_at),
    }));
  });

export const saveTask = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: {
    projectId: string;
    taskId?: string;
    title: string;
    detail?: string;
    dueAt?: string | null;
    status?: string;
  }) => input)
  .handler(async ({ context, data }) => {
    const { activity, assertWrite, db, id, membership, notifyMembers } = await import("./access.server");
    const member = await membership(context.userId, data.projectId);
    assertWrite(member.role);
    const title = data.title.trim().slice(0, 180);
    if (title.length < 2) throw new Error("Заглавието е задължително.");
    const status = data.status === "done" ? "done" : "open";
    const due = data.dueAt ? new Date(data.dueAt) : null;
    const sql = await db();
    if (data.taskId) {
      await sql`
        update tasks set title = ${title}, detail = ${data.detail?.slice(0, 1000) ?? null},
          status = ${status}, due_at = ${due && !Number.isNaN(due.getTime()) ? due.toISOString() : null},
          updated_at = now()
        where id = ${data.taskId} and project_id = ${data.projectId}
      `;
      if (status === "done") {
        await activity(sql, data.projectId, "task", "Завършена задача", title, "internal");
      }
      return { ok: true as const };
    }
    await sql`
      insert into tasks (id, project_id, title, detail, due_at)
      values (
        ${id()}, ${data.projectId}, ${title}, ${data.detail?.slice(0, 1000) ?? null},
        ${due && !Number.isNaN(due.getTime()) ? due.toISOString() : null}
      )
    `;
    await notifyMembers(sql, data.projectId, "task", "Нова задача", title);
    await activity(sql, data.projectId, "task", "Нова задача", title, "internal");
    return { ok: true as const };
  });

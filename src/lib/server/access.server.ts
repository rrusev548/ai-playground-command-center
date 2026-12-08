import { randomBytes } from "node:crypto";
import { getSql, type Sql } from "@/lib/db";
import { LIVE_PROVIDERS, WRITE_ROLES, ADMIN_ROLES } from "@/lib/domain/constants";

export function id() {
  return crypto.randomUUID();
}

export function randomKey() {
  return randomBytes(24).toString("hex");
}

export function iso(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString();
}

export function num(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "bigint") return Number(value);
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function asObject(value: unknown): Record<string, unknown> {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  if (typeof value === "object") return value as Record<string, unknown>;
  return {};
}

export type Membership = {
  projectId: string;
  workspaceId: string;
  role: string;
  projectName: string;
  ingestKey: string;
};

export async function db() {
  return getSql();
}

export async function membership(userId: string, projectId: string): Promise<Membership> {
  const sql = await getSql();
  const rows = await sql<{
    project_id: string;
    workspace_id: string;
    project_name: string;
    ingest_key: string;
    role: string;
  }>`
    select p.id as project_id, p.workspace_id, p.name as project_name, p.ingest_key, m.role
    from projects p
    join workspace_members m on m.workspace_id = p.workspace_id
    where p.id = ${projectId} and m.user_id = ${userId}
    limit 1
  `;
  const row = rows[0];
  if (!row) throw new Error("Няма достъп до този проект.");
  return {
    projectId: row.project_id,
    workspaceId: row.workspace_id,
    role: row.role,
    projectName: row.project_name,
    ingestKey: row.ingest_key,
  };
}

export function assertWrite(role: string) {
  if (!WRITE_ROLES.has(role)) throw new Error("Нямаш права за тази промяна.");
}

export function assertAdmin(role: string) {
  if (!ADMIN_ROLES.has(role)) throw new Error("Само собственик или администратор може това.");
}

export async function audit(
  sql: Sql,
  userId: string | null,
  projectId: string | null,
  action: string,
  detail: string | null,
) {
  await sql`
    insert into audit_logs (id, user_id, project_id, action, detail)
    values (${id()}, ${userId}, ${projectId}, ${action}, ${detail})
  `;
}

export async function activity(
  sql: Sql,
  projectId: string,
  kind: string,
  title: string,
  detail: string | null,
  sourceKind: string,
) {
  await sql`
    insert into activity_events (id, project_id, kind, title, detail, source_kind)
    values (${id()}, ${projectId}, ${kind}, ${title}, ${detail}, ${sourceKind})
  `;
}

export async function notifyMembers(
  sql: Sql,
  projectId: string,
  kind: string,
  title: string,
  body: string | null,
) {
  const members = await sql<{
    user_id: string;
    notif_prefs: unknown;
    dnd: boolean;
  }>`
    select m.user_id, pr.notif_prefs, pr.dnd
    from projects p
    join workspace_members m on m.workspace_id = p.workspace_id
    left join profiles pr on pr.user_id = m.user_id
    where p.id = ${projectId}
  `;
  for (const member of members) {
    const prefs = asObject(member.notif_prefs);
    if (prefs[kind] === false) continue;
    await sql`
      insert into notifications (id, user_id, project_id, kind, title, body)
      values (${id()}, ${member.user_id}, ${projectId}, ${kind}, ${title}, ${body})
    `;
  }
}

async function seedProject(sql: Sql, workspaceId: string, name: string, slug: string) {
  const projectId = id();
  const ingest = randomKey();
  await sql`
    insert into projects (id, workspace_id, slug, name, ingest_key)
    values (${projectId}, ${workspaceId}, ${slug}, ${name}, ${ingest})
  `;
  for (const provider of LIVE_PROVIDERS) {
    await sql`
      insert into integrations (id, project_id, provider, status, health)
      values (${id()}, ${projectId}, ${provider}, 'disconnected', 'unknown')
    `;
  }
  await activity(sql, projectId, "project", "Проектът е създаден", name, "internal");
  return projectId;
}

export async function bootstrap(userId: string, email: string | null) {
  const sql = await getSql();
  const display = email ? email.split("@")[0] : null;
  const existing = await sql<{ user_id: string }>`
    select user_id from profiles where user_id = ${userId}
  `;
  if (!existing[0]) {
    await sql`
      insert into profiles (user_id, display_name, email)
      values (${userId}, ${display}, ${email})
    `;
  } else if (email) {
    await sql`
      update profiles
      set email = ${email},
          display_name = coalesce(display_name, ${display}),
          updated_at = now()
      where user_id = ${userId}
    `;
  }

  let owned = await sql<{ id: string }>`
    select id from workspaces where owner_id = ${userId}
  `;
  if (!owned[0]) {
    const member = await sql<{ id: string }>`
      select workspace_id as id from workspace_members where user_id = ${userId} limit 1
    `;
    if (!member[0]) {
      const workspaceId = id();
      try {
        await sql`
          insert into workspaces (id, owner_id, name)
          values (${workspaceId}, ${userId}, ${"AI Playground"})
        `;
        await sql`
          insert into workspace_members (workspace_id, user_id, role)
          values (${workspaceId}, ${userId}, 'owner')
        `;
        const projectId = await seedProject(sql, workspaceId, "AI Playground", "ai-playground");
        await sql`
          update profiles set active_project_id = ${projectId}, updated_at = now()
          where user_id = ${userId}
        `;
      } catch {
        owned = await sql<{ id: string }>`select id from workspaces where owner_id = ${userId}`;
      }
    }
  }

  const profile = await sql<{ active_project_id: string | null }>`
    select active_project_id from profiles where user_id = ${userId}
  `;
  if (!profile[0]?.active_project_id) {
    const first = await sql<{ id: string }>`
      select p.id
      from projects p
      join workspace_members m on m.workspace_id = p.workspace_id
      where m.user_id = ${userId}
      order by p.created_at asc
      limit 1
    `;
    if (first[0]) {
      await sql`
        update profiles set active_project_id = ${first[0].id} where user_id = ${userId}
      `;
    }
  }
}

export async function createProjectForUser(userId: string, name: string) {
  const sql = await getSql();
  const ws = await sql<{ id: string; role: string }>`
    select w.id, m.role
    from workspaces w
    join workspace_members m on m.workspace_id = w.id
    where m.user_id = ${userId}
    order by case when w.owner_id = ${userId} then 0 else 1 end
    limit 1
  `;
  if (!ws[0]) throw new Error("Няма работно пространство.");
  assertAdmin(ws[0].role);
  const clean = name.trim().slice(0, 80);
  if (clean.length < 2) throw new Error("Името е твърде кратко.");
  const slugBase = clean
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  const slug = `${slugBase || "project"}-${randomKey().slice(0, 4)}`;
  const projectId = await seedProject(sql, ws[0].id, clean, slug);
  await audit(sql, userId, projectId, "project.create", clean);
  return projectId;
}

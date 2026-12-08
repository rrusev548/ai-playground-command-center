import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { NOTIF_KEYS, ADMIN_ROLES } from "@/lib/domain/constants";

export const getShell = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const { getSessionUser } = await import("@/lib/auth/verify.server");
    const { asObject, bootstrap, db, iso } = await import("./access.server");
    const session = await getSessionUser();
    await bootstrap(context.userId, session?.email ?? null);
    const sql = await db();
    const profiles = await sql<{
      display_name: string | null;
      email: string | null;
      locale: string;
      theme: string;
      ai_enabled: boolean;
      dnd: boolean;
      quiet_start: string | null;
      quiet_end: string | null;
      notif_prefs: unknown;
      active_project_id: string | null;
    }>`
      select display_name, email, locale, theme, ai_enabled, dnd, quiet_start, quiet_end, notif_prefs, active_project_id
      from profiles where user_id = ${context.userId}
    `;
    const profile = profiles[0];
    const projects = await sql<{
      id: string;
      name: string;
      slug: string;
      ingest_key: string;
      role: string;
      workspace_id: string;
      workspace_name: string;
    }>`
      select p.id, p.name, p.slug, p.ingest_key, m.role, w.id as workspace_id, w.name as workspace_name
      from projects p
      join workspace_members m on m.workspace_id = p.workspace_id
      join workspaces w on w.id = p.workspace_id
      where m.user_id = ${context.userId}
      order by p.created_at asc
    `;
    const active =
      projects.find((p) => p.id === profile?.active_project_id) ?? projects[0] ?? null;
    const unread = await sql<{ n: number }>`
      select count(*) as n from notifications where user_id = ${context.userId} and read = false
    `;
    const notifPrefs: Record<string, boolean> = {};
    for (const [key, value] of Object.entries(asObject(profile?.notif_prefs))) {
      if (typeof value === "boolean") notifPrefs[key] = value;
    }
    return {
      profile: {
        displayName: profile?.display_name ?? session?.email ?? "",
        email: profile?.email ?? session?.email ?? null,
        locale: profile?.locale === "en" ? "en" as const : "bg" as const,
        theme: profile?.theme === "light" ? "light" as const : "dark" as const,
        aiEnabled: profile?.ai_enabled !== false,
        dnd: Boolean(profile?.dnd),
        quietStart: profile?.quiet_start ?? null,
        quietEnd: profile?.quiet_end ?? null,
        notifPrefs,
      },
      workspace: active
        ? { id: active.workspace_id, name: active.workspace_name }
        : null,
      role: active?.role ?? "viewer",
      projects: projects.map((p) => ({ id: p.id, name: p.name, slug: p.slug })),
      activeProjectId: active?.id ?? null,
      ingestKey: active && ADMIN_ROLES.has(active.role) ? active.ingest_key : null,
      unreadNotifications: Number(unread[0]?.n ?? 0),
      serverTime: iso(new Date()),
    };
  });

export const updatePrefs = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: {
    locale?: string;
    theme?: string;
    aiEnabled?: boolean;
    dnd?: boolean;
    quietStart?: string | null;
    quietEnd?: string | null;
    displayName?: string;
    notifPrefs?: Record<string, boolean>;
  }) => input)
  .handler(async ({ context, data }) => {
    const { audit, db } = await import("./access.server");
    const sql = await db();
    if (data.locale === "en" || data.locale === "bg") {
      await sql`update profiles set locale = ${data.locale}, updated_at = now() where user_id = ${context.userId}`;
    }
    if (data.theme === "light" || data.theme === "dark") {
      await sql`update profiles set theme = ${data.theme}, updated_at = now() where user_id = ${context.userId}`;
    }
    if (typeof data.aiEnabled === "boolean") {
      await sql`update profiles set ai_enabled = ${data.aiEnabled}, updated_at = now() where user_id = ${context.userId}`;
    }
    if (typeof data.dnd === "boolean") {
      await sql`update profiles set dnd = ${data.dnd}, updated_at = now() where user_id = ${context.userId}`;
    }
    if (data.quietStart !== undefined) {
      await sql`update profiles set quiet_start = ${data.quietStart}, updated_at = now() where user_id = ${context.userId}`;
    }
    if (data.quietEnd !== undefined) {
      await sql`update profiles set quiet_end = ${data.quietEnd}, updated_at = now() where user_id = ${context.userId}`;
    }
    const name = data.displayName?.trim().slice(0, 80);
    if (name) {
      await sql`update profiles set display_name = ${name}, updated_at = now() where user_id = ${context.userId}`;
    }
    if (data.notifPrefs) {
      const prefs: Record<string, boolean> = {};
      for (const key of NOTIF_KEYS) {
        if (typeof data.notifPrefs[key] === "boolean") prefs[key] = data.notifPrefs[key];
      }
      await sql`
        update profiles
        set notif_prefs = notif_prefs || ${JSON.stringify(prefs)}::jsonb, updated_at = now()
        where user_id = ${context.userId}
      `;
    }
    await audit(sql, context.userId, null, "prefs.update", null);
    return { ok: true as const };
  });

export const setActiveProject = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { projectId: string }) => input)
  .handler(async ({ context, data }) => {
    const { db, membership } = await import("./access.server");
    await membership(context.userId, data.projectId);
    const sql = await db();
    await sql`
      update profiles set active_project_id = ${data.projectId}, updated_at = now()
      where user_id = ${context.userId}
    `;
    return { ok: true as const };
  });

export const createProject = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator((input: { name: string }) => input)
  .handler(async ({ context, data }) => {
    const { createProjectForUser, db } = await import("./access.server");
    const projectId = await createProjectForUser(context.userId, data.name);
    const sql = await db();
    await sql`
      update profiles set active_project_id = ${projectId} where user_id = ${context.userId}
    `;
    return { ok: true as const, projectId };
  });

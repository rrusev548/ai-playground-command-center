import { remote } from './mcp';
import { ownerPort } from './ports';
import { relay } from './owner-relay';
import { router, json, error, requireAuth, requireRole, db } from '@appdeploy/sdk';

import { table, keys, validate, type State, type Saved } from './model';
import { drive } from './drive';
export const handler = router({
  'POST /api/mcp': [async (ctx) => remote(ctx)],
  'GET /api/mcp': [async (ctx) => remote(ctx, true)],
  'POST /api/agents': [
    requireAuth(),
    requireRole('owner'),
    async (ctx) => ownerPort(ctx.user!.userId, ctx.body),
  ],
  'POST /api/owner-relay': [
    requireAuth(),
    requireRole('owner'),
    async (ctx) => relay(ctx.user!.userId, ctx.body),
  ],
  'POST /api/drive': [
    requireAuth(),
    requireRole('owner'),
    async (ctx) => drive(ctx.user!.userId, ctx.body),
  ],
  'GET /api/_healthcheck': [async () => json({ ok: true })],
  'GET /api/workspace': [
    requireAuth(),
    requireRole('owner'),
    async (ctx) => {
      try {
        const [current] = await db.get<Saved>(table, [ctx.user!.userId], {
          consistent: true,
        });
        return json(current ?? { revision: 0, state: null });
      } catch {
        return error('Неуспешно зареждане на данните.', 503);
      }
    },
  ],
  'GET /api/backup': [
    requireAuth(),
    requireRole('owner'),
    async (ctx) => {
      if (!/^[1-9]\d{0,8}$/.test(ctx.query.revision)) return error('Версия?', 400);
      try {
        const [snapshot] = await db.get<Saved>(
          'workspace_versions',
          [ctx.user!.userId + '_' + ctx.query.revision],
          { consistent: true },
        );
        return snapshot ? json(snapshot) : error('Липсва архив.', 404);
      } catch {
        return error('Грешка при четене.', 503);
      }
    },
  ],
  'PUT /api/workspace': [
    requireAuth(),
    requireRole('owner'),
    async (ctx) => {
      const body = ctx.body as { revision?: unknown; state?: unknown };
      if (!body || !Number.isSafeInteger(body.revision) || Number(body.revision) < 0)
        return error('Невалидна версия.', 400);
      let state: State;
      try {
        if ((body.state as State)?.schema !== 2) throw Error('Обнови приложението преди запис.');
        state = validate(body.state);
      } catch (e) {
        return error(e instanceof Error ? e.message : 'Невалидни данни.', 400);
      }
      const revision = Number(body.revision),
        id = ctx.user!.userId,
        next = { revision: revision + 1, state };
      try {
        const [prior] = await db.get<Saved>(table, [id], { consistent: true });
        if ((prior?.revision ?? 0) !== revision) return error('Конфликт на версиите.', 409);
        const now = new Date().toISOString();
        const canonical = (x: object) => JSON.stringify(x, Object.keys(x).sort());
        const changes: any[] = [];
        for (const k of keys) {
          const before = prior?.state?.[k] || [];
          if (before.some((x) => !state[k].some((y) => y.id === x.id)))
            return error('Използвай архивиране.', 400);
          for (const row of state[k]) {
            const old = before.find((x) => x.id === row.id);
            if (k === 'messages') {
              if (old && canonical(old) !== canonical(row))
                return error('Съобщенията са защитени.', 400);
              if (!old) {
                if (
                  before.some(
                    (m) =>
                      m.channel === row.channel &&
                      m.notes === row.notes &&
                      Date.now() - Date.parse(String(m.created)) < 15000,
                  )
                )
                  return error('Повторено съобщение.', 409);
                row.author = 'owner';
                row.created = now;
              }
            }
            if (!old || canonical(old) !== canonical(row)) {
              changes.push({
                k,
                id: row.id,
                title: row.title,
                at: now,
                action: !old ? 'add' : row.archived && !old.archived ? 'archive' : 'edit',
                status: row.status || '',
              });
            }
          }
        }
        state.history = [...changes, ...(prior?.state?.history || [])].slice(0, 100);
        if (new TextEncoder().encode(JSON.stringify(state)).length > 190000)
          return error('Няма място. Изтегли архив.', 413);
        if (prior) {
          const backupId = id + '_' + revision;
          const [made] = await db.tx.add('workspace_versions', [
            { id: backupId, revision, state: prior.state },
          ]);
          if (!made) {
            const [check] = await db.get<Saved>('workspace_versions', [backupId], {
              consistent: true,
            });
            if (!check || JSON.stringify(check.state) !== JSON.stringify(prior.state))
              return error('Неуспешен архив.', 503);
          }
        }
        if (revision === 0) {
          const [created] = await db.tx.add(table, [{ id, ...next }]);
          if (!created) return error('Конфликт на версиите.', 409);
        } else {
          const [updated] = await db.tx.update(table, [{ id, record: next, if: { revision } }], {
            patch: true,
          });
          if (!updated) return error('Конфликт на версиите.', 409);
        }
        return json(next);
      } catch {
        return error('Записът не е потвърден. Обнови, преди да опиташ отново.', 503);
      }
    },
  ],
});

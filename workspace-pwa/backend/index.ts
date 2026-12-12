import {
  router,
  json,
  error,
  requireAuth,
  requireRole,
  db,
} from '@appdeploy/sdk';

const keys = ['projects', 'tasks', 'agents', 'files', 'finances'] as const;
type Row = Record<string, string | number>;
type State = { schema: number } & Record<(typeof keys)[number], Row[]>;
type Saved = { revision: number; state: State };
const table = 'workspace_state';
const fields: Record<string, string[]> = {
  projects: ['id', 'title', 'status', 'url', 'notes'],
  tasks: [
    'id',
    'title',
    'project',
    'agent',
    'priority',
    'status',
    'url',
    'notes',
  ],
  agents: ['id', 'title', 'role', 'status', 'url', 'notes'],
  files: ['id', 'title', 'project', 'url', 'notes'],
  finances: [
    'id',
    'title',
    'project',
    'type',
    'amountCents',
    'date',
    'status',
    'notes',
  ],
};
function validate(input: unknown): State {
  if (!input || typeof input !== 'object') throw new Error('Невалидни данни.');
  const source = input as Record<string, unknown>;
  if (source.schema !== 1) throw new Error('Неподдържана версия.');
  if (new TextEncoder().encode(JSON.stringify(source)).length > 190000)
    throw new Error('Архивът е твърде голям.');
  const result = {
    schema: 1,
    projects: [],
    tasks: [],
    agents: [],
    files: [],
    finances: [],
  } as State;
  for (const key of keys) {
    const rows = source[key];
    if (!Array.isArray(rows) || rows.length > 250)
      throw new Error('Невалиден брой записи.');
    const ids = new Set<string>();
    for (const entry of rows) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry))
        throw new Error('Невалиден запис.');
      const item = entry as Record<string, unknown>,
        out: Row = {};
      for (const field of fields[key]) {
        const v = item[field];
        if (field === 'amountCents') {
          if (
            typeof v !== 'number' ||
            !Number.isSafeInteger(v) ||
            v < 1 ||
            v > 1000000000
          )
            throw new Error('Невалидна сума.');
          out[field] = v;
          continue;
        }
        if (v === undefined) {
          out[field] = '';
          continue;
        }
        if (
          typeof v !== 'string' ||
          v.length > (field === 'notes' ? 1600 : field === 'url' ? 2048 : 180)
        )
          throw new Error('Невалидно поле.');
        out[field] = v.trim();
      }
      const id = String(out.id);
      if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id) || ids.has(id) || !out.title)
        throw new Error('Липсва име или има дублиран ID.');
      ids.add(id);
      if (out.url) {
        try {
          if (new URL(String(out.url)).protocol !== 'https:') throw Error();
        } catch {
          throw new Error('Линковете трябва да са HTTPS.');
        }
      }
      if (key === 'files' && !out.url)
        throw new Error('Линкът е задължителен.');
      if (
        key === 'projects' &&
        !['За актуализация', 'Активен', 'Пауза', 'Завършен'].includes(
          String(out.status)
        )
      )
        throw new Error('Невалиден статус на проект.');
      if (
        key === 'agents' &&
        !['Ръчно', 'Неактивен'].includes(String(out.status))
      )
        throw new Error('Невалиден режим.');
      if (
        key === 'tasks' &&
        (![
          'Нова',
          'В работа',
          'За преглед',
          'Готова',
          'Готово',
          'Блокирана',
          'Отложена',
          'За корекция',
        ].includes(String(out.status)) ||
          !['Висок', 'Среден', 'Нисък'].includes(String(out.priority)))
      )
        throw new Error('Невалидна задача.');
      if (key === 'finances') {
        const d = String(out.date);
        if (
          !['Приход', 'Разход'].includes(String(out.type)) ||
          !['Платено', 'Очаква се'].includes(String(out.status)) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
          isNaN(Date.parse(d)) ||
          new Date(d).toISOString().slice(0, 10) !== d
        )
          throw new Error('Невалидна дата или вид на записа.');
      }
      result[key].push(out);
    }
  }
  const projects = new Set(result.projects.map(x => x.id)),
    agents = new Set(result.agents.map(x => x.id));
  for (const k of ['tasks', 'files', 'finances'] as const)
    for (const r of result[k])
      if (r.project && !projects.has(r.project))
        throw new Error('Несъществуващ проект.');
  for (const r of result.tasks)
    if (r.agent && !agents.has(r.agent))
      throw new Error('Несъществуващ изпълнител.');
  return result;
}
export const handler = router({
  'GET /api/_healthcheck': [async () => json({ ok: true })],
  'GET /api/workspace': [
    requireAuth(),
    requireRole('owner'),
    async ctx => {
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
  'PUT /api/workspace': [
    requireAuth(),
    requireRole('owner'),
    async ctx => {
      const body = ctx.body as { revision?: unknown; state?: unknown };
      if (
        !body ||
        !Number.isSafeInteger(body.revision) ||
        Number(body.revision) < 0
      )
        return error('Невалидна версия.', 400);
      let state: State;
      try {
        state = validate(body.state);
      } catch (e) {
        return error(e instanceof Error ? e.message : 'Невалидни данни.', 400);
      }
      const revision = Number(body.revision),
        id = ctx.user!.userId,
        next = { revision: revision + 1, state };
      try {
        if (revision === 0) {
          const [created] = await db.tx.add(table, [{ id, ...next }]);
          if (!created) return error('Конфликт на версиите.', 409);
        } else {
          const [updated] = await db.tx.update(
            table,
            [{ id, record: next, if: { revision } }],
            { patch: true }
          );
          if (!updated) return error('Конфликт на версиите.', 409);
        }
        return json(next);
      } catch {
        return error(
          'Записът не е потвърден. Обнови, преди да опиташ отново.',
          503
        );
      }
    },
  ],
});

export const keys = [
  'projects',
  'tasks',
  'agents',
  'files',
  'finances',
  'events',
  'messages',
  'channels',
] as const;
type Row = Record<string, string | number>;
export type State = { schema: number; history?: any[] } & Record<(typeof keys)[number], Row[]>;
export type Saved = { revision: number; state: State };
export const table = 'workspace_state';
const fields: Record<string, string[]> = {
  projects: ['id', 'title', 'status', 'url', 'notes'],
  tasks: ['id', 'title', 'project', 'agent', 'priority', 'status', 'url', 'notes'],
  agents: ['id', 'title', 'role', 'status', 'url', 'notes'],
  files: ['id', 'title', 'project', 'url', 'notes'],
  finances: ['id', 'title', 'project', 'type', 'amountCents', 'date', 'status', 'notes'],
};
Object.assign(fields, {
  events: ['id', 'title', 'date', 'category', 'project', 'notes', 'url'],
  channels: ['id', 'title', 'members', 'project', 'notes'],
  messages: ['id', 'title', 'notes', 'channel', 'reply', 'url', 'author', 'created'],
});
for (const k of ['projects', 'agents', 'tasks', 'files', 'finances', 'events', 'channels'])
  fields[k].push('archived', 'created', 'updated');
fields.projects.push(
  'category',
  'agent',
  'priority',
  'start',
  'due',
  'github',
  'description',
  'next',
  'blockers',
  'milestones',
);
fields.tasks.push(
  'due',
  'description',
  'checklist',
  'criteria',
  'comments',
  'file',
  'template',
  'completed',
  'source',
);
fields.agents.push('specialty', 'project', 'jetpost');
fields.files.push('task', 'category');
fields.finances.push('category', 'renew');
export function validate(input: unknown): State {
  if (!input || typeof input !== 'object') throw new Error('Невалидни данни.');
  const source = input as Record<string, unknown>;
  if (source.schema !== 1 && source.schema !== 2) throw new Error('Неподдържана версия.');
  if (new TextEncoder().encode(JSON.stringify(source)).length > 190000)
    throw new Error('Архивът е твърде голям.');
  const result = {
    schema: 2,
    events: [],
    messages: [],
    channels: [],
    projects: [],
    tasks: [],
    agents: [],
    files: [],
    finances: [],
  } as State;
  for (const key of keys) {
    const rows =
      source[key] ??
      (source.schema === 1 && ['events', 'messages', 'channels'].includes(key) ? [] : undefined);
    if (!Array.isArray(rows) || rows.length > 250) throw new Error('Невалиден брой записи.');
    const ids = new Set<string>();
    for (const entry of rows) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry))
        throw new Error('Невалиден запис.');
      const item = entry as Record<string, unknown>,
        out: Row = {};
      for (const field of fields[key]) {
        const v = item[field];
        if (field === 'amountCents') {
          if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 1 || v > 1000000000)
            throw new Error('Невалидна сума.');
          out[field] = v;
          continue;
        }
        if (v === undefined) {
          if (
            [
              'id',
              'title',
              'status',
              'url',
              'agent',
              'project',
              'priority',
              'notes',
              'role',
            ].includes(field)
          )
            out[field] = '';
          continue;
        }
        if (
          typeof v !== 'string' ||
          v.length >
            ([
              'notes',
              'description',
              'criteria',
              'comments',
              'milestones',
              'checklist',
              'members',
            ].includes(field)
              ? 1600
              : ['url', 'github', 'jetpost'].includes(field)
                ? 2048
                : 180)
        )
          throw new Error('Невалидно поле.');
        out[field] = v.trim();
      }
      const id = String(out.id);
      if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id) || ids.has(id) || !out.title)
        throw new Error('Липсва име или има дублиран ID.');
      ids.add(id);
      for (const f of ['date', 'start', 'due', 'renew'])
        if (
          out[f] &&
          (!/^\d{4}-\d{2}-\d{2}$/.test(String(out[f])) ||
            isNaN(Date.parse(String(out[f]))) ||
            new Date(String(out[f])).toISOString().slice(0, 10) !== out[f])
        )
          throw Error('Невалидна дата.');
      if (key === 'events' && !out.date) throw Error('Липсва дата.');
      for (const field of ['url', 'github', 'jetpost'])
        if (out[field]) {
          try {
            const u = new URL(String(out[field]));
            if (u.protocol !== 'https:' || u.username || u.password) throw Error();
          } catch {
            throw new Error('Линковете трябва да са HTTPS.');
          }
        }
      if (key === 'files' && !out.url) throw new Error('Линкът е задължителен.');
      if (
        key === 'projects' &&
        !['За актуализация', 'Активен', 'Пауза', 'Завършен'].includes(String(out.status))
      )
        throw new Error('Невалиден статус на проект.');
      if (key === 'agents' && !['Ръчно', 'Неактивен'].includes(String(out.status)))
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
          !['Приход', 'Разход', 'Цел'].includes(String(out.type)) ||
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
  for (const row of result.tasks)
    if (row.completed && !/^\d{4}-\d{2}-\d{2}$/.test(String(row.completed)))
      throw Error('Невалидна дата.');
  for (const row of result.finances)
    if (row.type === 'Цел' && row.status !== 'Очаква се') throw Error('Целта не е плащане.');
  const projects = new Set(result.projects.map((x) => x.id)),
    agents = new Set(result.agents.map((x) => x.id));
  for (const k of ['tasks', 'files', 'finances', 'events', 'agents', 'channels'] as const)
    for (const r of result[k])
      if (r.project && !projects.has(r.project)) throw new Error('Несъществуващ проект.');
  for (const r of [...result.tasks, ...result.projects])
    if (r.agent && !agents.has(r.agent)) throw new Error('Несъществуващ изпълнител.');

  for (const r of result.messages) {
    if (
      !result.channels.some((c) => c.id === r.channel) ||
      !r.notes ||
      (r.reply &&
        !result.messages.some((t) => t.id === r.reply && t.channel === r.channel && t.id !== r.id))
    )
      throw Error('Невалидна нишка.');
  }
  for (const r of result.channels)
    if (
      String(r.members || '')
        .split(',')
        .some((id) => id && !agents.has(id))
    )
      throw Error('Невалиден участник.');
  for (const r of result.tasks)
    if (r.file && !result.files.some((f) => f.id === r.file)) throw Error('Невалиден файл.');
  for (const r of result.files)
    if (r.task && !result.tasks.some((t) => t.id === r.task)) throw Error('Невалидна задача.');
  return result;
}

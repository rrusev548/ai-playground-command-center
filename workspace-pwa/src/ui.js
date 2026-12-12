import {
  createElement,
  House,
  FolderKanban,
  ListChecks,
  Bot,
  Grid2x2,
  RefreshCw,
  Bell,
  Plus,
  ChevronRight,
  MessagesSquare,
  CalendarDays,
  Wallet,
  Files,
  Settings,
  ChartNoAxesCombined,
  Search,
  Archive,
  History,
  Cloud,
} from 'lucide';
const icons = {
  home: House,
  projects: FolderKanban,
  tasks: ListChecks,
  agents: Bot,
  more: Grid2x2,
  refresh: RefreshCw,
  alerts: Bell,
  add: Plus,
  arrow: ChevronRight,
  channels: MessagesSquare,
  events: CalendarDays,
  finances: Wallet,
  files: Files,
  settings: Settings,
  reports: ChartNoAxesCombined,
  search: Search,
  archive: Archive,
  history: History,
  drive: Cloud,
};
export const icon = (k) => (icons[k] ? createElement(icons[k]).outerHTML : '');
export const e = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const btn = (a, t, c = '') =>
  `<button type="button" data-a="${e(a)}" class="${c}">${t}</button>`;
export const link = (url, t = 'Отвори') => {
  try {
    const u = new URL(url);
    if (u.protocol === 'https:' && !u.username && !u.password)
      return `<a rel="noopener noreferrer" target="_blank" href="${e(u.href)}">${e(t)} ↗</a>`;
  } catch {}
  return '';
};
export const names = {
  home: 'Начало',
  projects: 'Проекти',
  tasks: 'Задачи',
  agents: 'Агенти',
  more: 'Още',
  finances: 'Финанси',
  files: 'Файлове',
  events: 'Календар',
  channels: 'Разговори',
  messages: 'Съобщения',
  reports: 'Отчети',
  settings: 'Настройки',
  history: 'Дневник',
  alerts: 'Известия',
  archive: 'Архив',
  drive: 'Google Drive',
  search: 'Търсене',
};
export const empty = '<p class="empty">Няма налични данни</p>';
export const opts = (arr, v) =>
  arr
    .map((x) => {
      const [key, label] = typeof x === 'string' ? [x, x] : [x.id, x.title];
      return `<option value="${e(key)}" ${key === v ? 'selected' : ''}>${e(label)}</option>`;
    })
    .join('');
export const select = (key, arr, v, t) =>
  `<select aria-label="${e(t)}" data-filter="${key}">${opts([{ id: '', title: t }, ...arr], v)}</select>`;
export const stamp = (x) =>
  x
    ? new Date(x).toLocaleString('bg-BG', {
        timeZone: 'Europe/Sofia',
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : '';
export const download = (name, s, type = 'text/plain') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([s], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
};
export const csv = (rows) => {
  const cols = [...new Set(rows.flatMap(Object.keys))];
  return (
    '\ufeff' +
    [cols, ...rows.map((r) => cols.map((k) => r[k] ?? ''))]
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v)
                .replace(/^([\s]*[=+@-])/, "'$1")
                .replaceAll('"', '""') +
              '"',
          )
          .join(';'),
      )
      .join('\r\n')
  );
};
export const groups = [
  'projects',
  'tasks',
  'agents',
  'files',
  'finances',
  'events',
  'channels',
  'messages',
];
export const normalize = (d) => ({
  ...Object.fromEntries(groups.map((k) => [k, []])),
  history: [],
  ...d,
  schema: 2,
});
export function merge(current, incoming) {
  if (![1, 2].includes(incoming?.schema)) throw Error('Невалиден архив');
  const next = structuredClone(current),
    adds = [],
    updates = [];
  for (const k of groups) {
    const list = incoming[k] ?? (incoming.schema === 1 && groups.indexOf(k) >= 5 ? [] : null);
    if (!Array.isArray(list)) throw Error('Липсва раздел');
    const ids = new Set();
    for (const x of list) {
      if (
        !x?.title ||
        typeof x.title !== 'string' ||
        typeof x.id !== 'string' ||
        !/^[\w-]{1,100}$/.test(x.id) ||
        ids.has(x.id)
      )
        throw Error('Невалиден или повторен запис');
      ids.add(x.id);
      const old = next[k].find((r) => r.id === x.id);
      if (!old) {
        next[k].push(x);
        adds.push(names[k] + ' · ' + x.title);
      } else if (Object.keys(x).some((key) => x[key] !== old[key] && (x[key] || old[key]))) {
        if (k === 'messages') throw Error('Конфликт в съобщенията');
        next[k][next[k].indexOf(old)] = { ...old, ...x };
        updates.push(names[k] + ' · ' + x.title);
      }
    }
  }
  return { next, adds, updates };
}

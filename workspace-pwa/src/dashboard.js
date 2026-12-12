import { btn, e, icon, empty } from './ui.js';
import { work, tests, today } from './tasks.js';
import { chart } from './finance.js';
export const metrics = {
  active: 'Активни задачи',
  today: 'За днес',
  late: 'Просрочени',
  blocked: 'Блокирани',
  done: 'Завършени',
};
export function dashboard(d, card, history) {
  const rows = work(d),
    projects = d.projects.filter((x) => !x.archived && x.status === 'Активен');
  const tile = (a, v, t) =>
    btn(a, `<strong>${v}</strong><small>${t}</small>`, 'tile ' + a.split(':')[1]);
  const first = rows
    .filter(tests.active)
    .sort(
      (a, b) =>
        Number(tests.late(b)) - Number(tests.late(a)) ||
        Number(tests.priority(b)) - Number(tests.priority(a)) ||
        (a.due || 'z').localeCompare(b.due || 'z'),
    )
    .slice(0, 4);
  return `<div class="row between"><h1>Днес</h1><small>${e(today())} · София</small></div>
 <div class="grid">${tile('metric:projects', projects.length, 'Активни проекти')}${Object.entries(
   metrics,
 )
   .map(([k, t]) => tile('metric:' + k, rows.filter(tests[k]).length, t))
   .join('')}</div>
 <div class="row quick">${btn('new:tasks', icon('add') + 'Задача', 'primary')}${btn('go:channels', icon('channels') + 'Чат')}${btn('go:events', icon('events') + 'План')}</div>
 <div class="row between"><h2>Следващи действия</h2>${btn('go:tasks', 'Всички →', 'text')}</div>${first.map((t) => card('tasks', t)).join('') || empty}
 <h2>Финанси · ${today().slice(0, 7)}</h2>${chart(d.finances.filter((x) => !x.archived && x.date.startsWith(today().slice(0, 7))))}
 <h2>Последни промени</h2>${history(d.history.slice(0, 5))}
 <h2>Последно добавени файлове</h2>${
   d.files
     .filter((f) => !f.archived && f.created)
     .slice(-3)
     .reverse()
     .map((f) => card('files', f))
     .join('') || empty
 }
 ${btn('go:drive', 'Drive · провери достъпа')}<p>Агенти · ръчно. Няма текуща телеметрия за автоматизациите.</p>`;
}

import { work, tests, done, today, progress } from './tasks.js';
import { totals, euro, kinds } from './finance.js';
import { range } from './calendar.js';
export function report(d, f) {
  const covers = range(f.date, f.period);
  const tasks = work(d).filter(
    (t) => (!f.agent || t.agent === f.agent) && (!f.project || t.project === f.project),
  );
  const closed = tasks.filter((t) => done(t) && covers(t.completed));
  const money = d.finances.filter(
    (x) => !x.archived && covers(x.date) && (!f.project || x.project === f.project),
  );
  return [
    'AI WORKSPACE · ' + f.date + ' · ' + f.period,
    [
      d.projects.find((x) => x.id === f.project)?.title,
      d.agents.find((x) => x.id === f.agent)?.title,
    ]
      .filter(Boolean)
      .join(' / '),
    'Завършени през периода (с дата) — ' + closed.length,
    ...closed.map((x) => '✓ ' + x.title),
    'Състояние към ' + today(),
    'Напредък — ' + (tasks.length ? progress(tasks) + '%' : '—'),
    ...Object.entries({
      active: 'Активни',
      blocked: 'Блокирани',
      late: 'Просрочени',
      priority: 'Приоритетни',
    }).map(([k, l]) => {
      const rows = tasks.filter(tests[k]);
      return (
        l + ' · ' + rows.length + '\n' + rows.map((x) => x.title + ' ' + (x.due || '')).join('\n')
      );
    }),
    'Финанси за периода · всички изпълнители',
    money.length
      ? Object.entries(totals(money))
          .map(([k, n]) => kinds[k] + ' ' + euro(n))
          .join('\n')
      : 'Няма налични данни',
  ].join('\n');
}

import { tests, work } from './tasks.js';
import { empty, btn } from './ui.js';
export function alerts(d, card, rev) {
  const tasks = work(d);
  return (
    [
      ['Просрочени', tasks.filter(tests.late)],
      ['Блокирани', tasks.filter(tests.blocked)],
      ['Със срок', tasks.filter((t) => tests.active(t) && t.due && !tests.late(t))],
      ['Завършени', tasks.filter(tests.done)],
      [
        'Очаквани плащания',
        d.finances.filter((x) => !x.archived && x.type !== 'Цел' && x.status === 'Очаква се'),
        'finances',
      ],
    ]
      .map(
        ([t, rows, k]) =>
          '<h2>' + t + '</h2>' + (rows.map((x) => card(k || 'tasks', x)).join('') || empty),
      )
      .join('') +
    btn('go:settings', 'Архиви · текуща версия ' + rev) +
    btn('go:drive', 'Провери Drive')
  );
}

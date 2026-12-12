import { work } from './tasks.js';
export function events(d) {
  return ['projects', 'tasks', 'events', 'finances']
    .flatMap((k) =>
      (k === 'tasks' ? work(d) : d[k])
        .filter((x) => !x.archived && x.type !== 'Цел')
        .flatMap((x) =>
          ['due', 'date', 'renew']
            .filter((f) => x[f])
            .map((f) => ({
              k,
              id: x.id,
              title: (f === 'renew' ? 'Подновяване · ' : '') + x.title,
              date: x[f],
              f,
              project: k === 'projects' ? x.id : x.project,
            })),
        ),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}
export function range(date, period) {
  const sun = new Date(date).getUTCDay();
  const start =
    period === 'week'
      ? new Date(Date.parse(date) - ((sun + 6) % 7) * 86400000).toISOString().slice(0, 10)
      : period === 'month'
        ? date.slice(0, 7) + '-01'
        : date;
  const end =
    period === 'month'
      ? date.slice(0, 7) + '-31'
      : period === 'week'
        ? new Date(Date.parse(start) + 518400000).toISOString().slice(0, 10)
        : date;
  return (v) => v >= start && v <= end;
}
export function ics(rows) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AW//BG',
    ...rows.flatMap((x) => [
      'BEGIN:VEVENT',
      'UID:' + x.k + '-' + x.id + '-' + x.f + '@aw',
      'DTSTAMP:' + stamp,
      'DTSTART;VALUE=DATE:' + x.date.replaceAll('-', ''),
      'SUMMARY:' + x.title.replace(/([\\;,])/g, '\\$1').replace(/[\r\n]+/g, '\\n'),
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

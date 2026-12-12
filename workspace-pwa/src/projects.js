import { work, progress } from './tasks.js';
import { btn, empty } from './ui.js';
import { chart } from './finance.js';
export function related(d, k, x, card) {
  const tasks = work(d).filter((t) => t[k === 'agents' ? 'agent' : 'project'] === x.id);
  const n = progress(tasks);
  return `<h2>Задачи · ${n === null ? '—' : n + '%'}</h2>${n !== null ? '<progress max="100" value="' + n + '"></progress>' : ''}${tasks.map((t) => card('tasks', t)).join('') || empty}${btn('new:tasks', '+ Задача')}${
    k === 'projects'
      ? ['files', 'events', 'channels', 'finances']
          .map(
            (key) =>
              '<h2>' +
              { files: 'Файлове', events: 'Календар', channels: 'Разговори', finances: 'Финанси' }[
                key
              ] +
              '</h2>' +
              (key === 'finances'
                ? chart(d.finances.filter((f) => !f.archived && f.project === x.id))
                : '') +
              d[key]
                .filter((y) => y.project === x.id && !y.archived)
                .map((y) => card(key, y))
                .join('') +
              btn('new:' + key, '+ Добави'),
          )
          .join('')
      : ''
  }`;
}

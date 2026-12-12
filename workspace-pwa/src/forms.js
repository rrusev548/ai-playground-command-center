import { e, opts, btn } from './ui.js';
import { priorities, statuses, today } from './tasks.js';
const labels = {
  title: 'Име',
  status: 'Статус',
  agent: 'Изпълнител',
  project: 'Проект',
  priority: 'Приоритет',
  category: 'Категория',
  description: 'Описание',
  due: 'Краен срок',
  start: 'Начало',
  notes: 'Бележки',
  blockers: 'Блокери',
  next: 'Следващо действие',
  github: 'GitHub',
  milestones: 'Етапи и цели',
  url: 'HTTPS връзка',
  criteria: 'Критерии за приемане',
  comments: 'Коментари',
  checklist: 'Подзадачи · по една на ред',
  file: 'Файл',
  role: 'Роля',
  jetpost: 'Jetpost',
  specialty: 'Специализация',
  date: 'Дата',
  amount: 'Сума в EUR',
  renew: 'Подновяване',
  task: 'Задача',
  members: 'Участници',
  type: 'Вид',
  template: 'Шаблон',
};
const fields = {
  projects:
    'title description category status priority agent start due url github next blockers milestones notes',
  tasks:
    'title description project agent priority status due checklist criteria file url notes comments template',
  agents: 'title role specialty project status url jetpost notes',
  files: 'title url project task category notes',
  events: 'title category date project url notes',
  finances: 'title type amount status date project category renew notes',
  channels: 'title project members notes',
};
export function form(d, k, x) {
  const options = {
    status: {
      projects: ['За актуализация', 'Активен', 'Пауза', 'Завършен'],
      tasks: statuses,
      agents: ['Ръчно', 'Неактивен'],
      finances: ['Очаква се', 'Платено'],
    }[k],
    priority: priorities,
    type: ['Приход', 'Разход', 'Цел'],
    agent: d.agents,
    project: d.projects,
    task: d.tasks,
    file: d.files,
    template: [
      { id: '', title: 'Не' },
      { id: 'yes', title: 'Да' },
    ],
  };
  return (
    fields[k]
      .split(' ')
      .map((key) => {
        const v =
          x[key] ??
          (key === 'amount' && x.amountCents
            ? (x.amountCents / 100).toFixed(2)
            : key === 'date'
              ? today()
              : key === 'priority'
                ? 'Среден'
                : '');
        const type = ['due', 'date', 'start', 'renew'].includes(key)
          ? 'date'
          : ['url', 'github', 'jetpost'].includes(key)
            ? 'url'
            : 'text';
        const args = `name="${key}" ${['title', 'amount', 'date'].includes(key) || (key === 'url' && k === 'files') ? 'required' : ''}`;
        if (key === 'members')
          return (
            '<fieldset><legend>Участници · ръчно</legend>' +
            d.agents
              .map(
                (a) =>
                  `<label class="row"><input type="checkbox" name="members" value="${e(a.id)}" ${v.split(',').includes(a.id) ? 'checked' : ''}>${e(a.title)}</label>`,
              )
              .join('') +
            '</fieldset>'
          );
        const input = options[key]
          ? `<select ${args}>${opts([...(['project', 'agent', 'file', 'task'].includes(key) ? [{ id: '', title: '—' }] : []), ...options[key]], v === 'Готово' ? 'Готова' : v)}</select>`
          : ['description', 'notes', 'checklist', 'milestones', 'comments', 'criteria'].includes(
                key,
              )
            ? `<textarea ${args} maxlength="1600">${e(v)}</textarea>`
            : `<input ${args} type="${type}" maxlength="${type === 'url' ? 2048 : 180}" ${key === 'amount' ? 'inputmode="decimal"' : ''} value="${e(v)}">`;
        return `<label>${key === 'url' && k === 'tasks' ? 'Резултат' : key === 'url' && k === 'projects' ? 'Google Drive' : labels[key]}${input}</label>`;
      })
      .join('') +
    '<footer>' +
    btn('cancel', 'Отказ') +
    '<button class="primary" type="submit">Запази</button></footer>'
  );
}
export function details(x, d) {
  return Object.entries(labels)
    .filter(
      ([k]) => x[k] && !['title', 'url', 'github', 'jetpost', 'members', 'amount'].includes(k),
    )
    .map(([key, l]) => {
      const v = d[key + 's']?.find((y) => y.id === x[key])?.title || x[key];
      return `<small>${l}</small><p>${e(v)}</p>`;
    })
    .join('');
}

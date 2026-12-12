import { auth, api } from '@appdeploy/client';
import './styles.css';

const root = document.querySelector('#app');
const blank = () => ({
  schema: 1,
  projects: [],
  tasks: [],
  agents: [],
  files: [],
  finances: [],
});
const groups = ['projects', 'tasks', 'agents', 'files', 'finances'];
const labels = {
  home: 'Начало',
  projects: 'Проекти',
  tasks: 'Задачи',
  agents: 'Агенти',
  files: 'Файлове',
  finances: 'Финанси',
  reports: 'Отчети',
  more: 'Още',
  settings: 'Настройки',
};
const icons = { home: '⌂', projects: '▤', tasks: '☑', agents: '◎', more: '⋯' };
const statuses = [
  'Нова',
  'В работа',
  'За преглед',
  'Готова',
  'Блокирана',
  'Отложена',
  'За корекция',
];
let data = blank(),
  revision = 0,
  page = 'home',
  user = null,
  busy = false,
  filter = '',
  taskStatus = '',
  reportMonth = monthNow(),
  installEvent = null;
const safe = v =>
  String(v ?? '').replace(
    /[&<>"']/g,
    c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]
  );
const money = cents =>
  new Intl.NumberFormat('bg-BG', { style: 'currency', currency: 'EUR' }).format(
    cents / 100
  );
function monthNow() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Sofia',
    year: 'numeric',
    month: '2-digit',
  }).format(new Date());
}
function today() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Sofia',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}
function link(v) {
  try {
    const u = new URL(v);
    return u.protocol === 'https:' ? u.href : '';
  } catch {
    return '';
  }
}
function anchor(url, label = 'Отвори') {
  const href = link(url);
  return href
    ? '<a target="_blank" rel="noopener noreferrer" href="' +
        safe(href) +
        '">' +
        safe(label) +
        ' ↗</a>'
    : '';
}
function getTitle(group, id) {
  return data[group].find(x => x.id === id)?.title || '—';
}
function statusPill(s) {
  return (
    '<span class="pill ' +
    (['Готова', 'Активен', 'Платено'].includes(s)
      ? 'good'
      : ['Блокирана', 'Отложена', 'Очаква се'].includes(s)
        ? 'warn'
        : '') +
    '">' +
    safe(s || '—') +
    '</span>'
  );
}
function metric(label, value, detail = '') {
  return (
    '<div class="metric"><small>' +
    safe(label) +
    '</small><strong>' +
    safe(value) +
    '</strong><small>' +
    safe(detail) +
    '</small></div>'
  );
}
function notify(message, isError = false) {
  const el = document.querySelector('#message');
  if (el) {
    el.textContent = message;
    el.className = 'notice' + (isError ? ' error' : '');
    el.hidden = false;
  }
}
function errorText(e) {
  const status = e?.response?.status;
  if (status === 409)
    return 'Има по-нови данни. Обнови таблото и повтори промяната.';
  if (status === 403) return 'Достъпът е разрешен само за собственика.';
  if (status === 429)
    return 'Достигнат е лимитът на услугата. Опитай по-късно.';
  return (
    e?.response?.data?.error ||
    e?.response?.data?.message ||
    'Връзката или записът не успя. Обнови, за да провериш записа.'
  );
}
function lockScreen(
  message = 'Лично пространство. Влез с акаунта, с който е създадено приложението.'
) {
  root.innerHTML =
    '<div class="login"><div class="panel"><div class="mark">AW</div><div class="eyebrow spaced">PRIVATE WORKSPACE</div><h1>AI WORKSPACE<br>Command Center</h1><p class="sub">' +
    safe(message) +
    '</p><button class="primary" data-action="login">Вход в приложението</button>' +
    (user
      ? '<button class="wide spaced" data-action="logout">Изход / смени акаунта</button>'
      : '') +
    '<p class="muted spaced">Данните са достъпни само след потвърден вход. Няма публично табло.</p><div id="message" hidden></div></div></div>';
}
async function load() {
  const res = await api.get('/api/workspace');
  if (!res.data || !Number.isInteger(res.data.revision))
    throw Error('Invalid response');
  data = res.data.state || blank();
  revision = res.data.revision;
}
async function start() {
  root.innerHTML =
    '<div class="login"><div class="panel"><div class="mark">AW</div><h1>AI WORKSPACE</h1><p class="muted">Проверка на достъпа…</p></div></div>';
  try {
    user = await auth.getUser();
    if (!user) {
      lockScreen();
      return;
    }
    await load();
    render();
  } catch (e) {
    lockScreen(errorText(e));
  }
}
function totals(month = null) {
  let income = 0,
    expense = 0,
    pending = 0;
  for (const f of data.finances) {
    if (month && !f.date.startsWith(month)) continue;
    if (f.status !== 'Платено') {
      if (f.type === 'Приход') pending += f.amountCents;
      continue;
    }
    if (f.type === 'Приход') income += f.amountCents;
    else expense += f.amountCents;
  }
  return { income, expense, pending, net: income - expense };
}
const completed = t => t.status === 'Готова' || t.status === 'Готово';
function home() {
  const t = totals(monthNow());
  const open = data.tasks.filter(x => !completed(x) && x.status !== 'Отложена');
  const done = data.tasks.filter(completed).length;
  return (
    '<div class="eyebrow">COMMAND CENTER · EUROPE/SOFIA</div><h1 class="title">Твоят работен център</h1><p class="sub">Проекти, задачи, файлове и финанси на едно място.</p><div class="metrics">' +
    metric('Проекти', data.projects.length) +
    metric('Активни задачи', open.length) +
    metric('Приходи · месец', money(t.income), 'Само платени') +
    metric('Баланс · месец', money(t.net)) +
    '</div><h2 class="section-title">Бързи действия</h2><div class="menu-grid"><button data-go="tasks">＋ Задачи</button><button data-go="files">↗ Google Drive</button><button data-go="finances">＋ Финанси</button><button data-go="reports">▤ Отчети</button></div><h2 class="section-title">Напредък</h2><div class="panel"><div class="report-row"><strong>' +
    done +
    ' / ' +
    data.tasks.length +
    ' задачи</strong><small>Завършени</small></div><div class="bar"><span style="width:' +
    (data.tasks.length ? (100 * done) / data.tasks.length : 0) +
    '%"></span></div></div><h2 class="section-title">Приоритетни задачи</h2><div class="list">' +
    (open
      .filter(x => x.priority === 'Висок')
      .slice(0, 3)
      .map(x => item('tasks', x))
      .join('') ||
      '<div class="panel muted">Няма регистрирани задачи с висок приоритет.</div>') +
    '</div>' +
    (!data.projects.length
      ? '<div class="notice spaced">Започни с импорт на подготвеното контролно табло от Google Drive или добави проект. <button class="wide spaced" data-go="settings">Импорт и настройки</button></div>'
      : '')
  );
}
const singular = {
  projects: 'проект',
  tasks: 'задача',
  agents: 'агент',
  files: 'файл / линк',
  finances: 'запис',
};
function item(group, x) {
  let detail = '';
  if (group === 'projects')
    detail =
      statusPill(x.status) +
      '<p>' +
      data.tasks.filter(t => t.project === x.id && !completed(t)).length +
      ' незавършени задачи</p>';
  if (group === 'tasks')
    detail =
      statusPill(x.status) +
      ' ' +
      statusPill(x.priority) +
      '<p>' +
      safe(getTitle('projects', x.project)) +
      ' · ' +
      safe(getTitle('agents', x.agent)) +
      '</p>';
  if (group === 'agents')
    detail = statusPill(x.status) + '<p>' + safe(x.role) + '</p>';
  if (group === 'files')
    detail = '<p>' + safe(getTitle('projects', x.project)) + '</p>';
  if (group === 'finances')
    detail =
      statusPill(x.status) +
      '<p>' +
      safe(x.type) +
      ' · ' +
      safe(money(x.amountCents)) +
      ' · ' +
      safe(x.date) +
      '</p>';
  return (
    '<article class="item"><div><h3>' +
    safe(x.title) +
    '</h3>' +
    detail +
    (x.notes ? '<p>' + safe(x.notes) + '</p>' : '') +
    '</div><div class="actions">' +
    anchor(x.url) +
    (group === 'tasks' && !completed(x)
      ? '<button data-action="done" data-id="' +
        safe(x.id) +
        '">Готова ✓</button>'
      : '') +
    '<button data-action="edit" data-group="' +
    group +
    '" data-id="' +
    safe(x.id) +
    '">Редакция</button><button class="danger" data-action="delete" data-group="' +
    group +
    '" data-id="' +
    safe(x.id) +
    '">Изтрий</button></div></article>'
  );
}
function listPage(group) {
  const descriptions = {
    projects: 'Лични проекти и връзки към работните папки.',
    tasks: 'Възлагай задачи ръчно, следи приоритет и резултат.',
    agents: 'Контакти, роли и ръчно възлагане. Няма автоматично стартиране.',
    files:
      'Линкове към оригиналните файлове в Google Drive. Достъпът остава с разрешенията на Drive.',
    finances: 'Ръчни записи в EUR. Не е свързано с банка.',
  };
  return (
    '<div class="page-head"><div><h1 class="title">' +
    labels[group] +
    '</h1><p class="sub">' +
    descriptions[group] +
    '</p></div><button class="primary" data-action="add" data-group="' +
    group +
    '">＋ Добави ' +
    singular[group] +
    '</button></div>' +
    (group === 'finances'
      ? '<div class="metrics">' +
        metric('Приходи', money(totals().income), 'Платени, общо') +
        metric('Разходи', money(totals().expense), 'Платени, общо') +
        metric('Баланс', money(totals().net)) +
        metric('Очаквани приходи', money(totals().pending)) +
        '</div><div class="spaced"></div>'
      : '') +
    '<div class="toolbar"><input id="filter" type="search" placeholder="Търси…" value="' +
    safe(filter) +
    '" aria-label="Търси">' +
    (group === 'tasks'
      ? '<select id="task-status" aria-label="Статус"><option value="">Всички</option>' +
        statuses
          .map(
            s =>
              '<option ' +
              (s === taskStatus ? 'selected' : '') +
              '>' +
              s +
              '</option>'
          )
          .join('') +
        '</select>'
      : '') +
    '</div><div id="results" class="list">' +
    listItems(group) +
    '</div>'
  );
}
function listItems(group) {
  const rows = data[group].filter(
    x =>
      (!filter ||
        JSON.stringify(x).toLowerCase().includes(filter.toLowerCase())) &&
      (group !== 'tasks' || !taskStatus || x.status === taskStatus)
  );
  return (
    rows.map(x => item(group, x)).join('') ||
    '<div class="panel empty"><strong>Няма записи</strong><p>Добави ' +
      singular[group] +
      ' или промени филтъра.</p></div>'
  );
}
function reports() {
  const t = totals(reportMonth);
  const done = data.tasks.filter(completed).length;
  const rows = statuses
    .map(
      s =>
        '<div class="report-row"><span>' +
        s +
        '</span><strong>' +
        data.tasks.filter(
          x => x.status === s || (s === 'Готова' && x.status === 'Готово')
        ).length +
        '</strong></div>'
    )
    .join('');
  return (
    '<h1 class="title">Отчети</h1><p class="sub">Реални изчисления от текущите записи. Финансов период: избраният месец; задачи: текущо състояние.</p><label>Месец<input id="report-month" type="month" value="' +
    safe(reportMonth) +
    '"></label><div class="metrics spaced">' +
    metric('Приходи', money(t.income)) +
    metric('Разходи', money(t.expense)) +
    metric('Баланс', money(t.net)) +
    metric('Очаквани приходи', money(t.pending)) +
    '</div><h2 class="section-title">Задачи · ' +
    done +
    '/' +
    data.tasks.length +
    '</h2><div class="panel">' +
    rows +
    '</div><h2 class="section-title">Проекти</h2><div class="panel">' +
    (data.projects
      .map(
        p =>
          '<div class="report-row"><span>' +
          safe(p.title) +
          '</span><strong>' +
          data.tasks.filter(x => x.project === p.id && completed(x)).length +
          '/' +
          data.tasks.filter(x => x.project === p.id).length +
          '</strong></div>'
      )
      .join('') || '<small>Няма проекти.</small>') +
    '</div><button class="primary wide spaced" data-action="report">Изтегли отчет (.txt)</button>'
  );
}
function settings() {
  return (
    '<h1 class="title">Настройки</h1><p class="sub">Сигурен личен достъп · облачно съхранение · EUR</p><div class="panel stack"><strong>Импорт на контролното табло</strong><small>Отвори Google Drive и изтегли подготвения файл AI_WORKSPACE_IMPORT.json. Избери го тук. Импортът добавя липсващи ID, без да презаписва съществуващите.</small><button class="primary" data-action="import">Импортирай JSON</button><input class="fileinput" id="import-file" type="file" accept=".json,application/json"><button data-action="backup">Изтегли архив JSON</button><small>Качи архива обратно в Google Drive при нужда. Няма автоматична двупосочна синхронизация.</small></div><div class="panel stack spaced"><strong>Инсталиране на телефона</strong><small>Отвори в Chrome и избери „Добавяне към началния екран“ или „Инсталиране“. Данните изискват интернет и вход.</small>' +
    (installEvent
      ? '<button data-action="install">Инсталирай приложението</button>'
      : '') +
    '</div><div class="panel stack spaced"><strong>Сесия</strong><small>' +
    safe(user?.email || 'Потвърден акаунт') +
    '</small><button data-action="refresh">Обнови от облака</button><button data-action="logout">Изход</button></div>'
  );
}
function more() {
  return (
    '<h1 class="title">Още</h1><p class="sub">Управление и ресурси</p><div class="menu-grid">' +
    ['files', 'finances', 'reports', 'settings']
      .map(p => '<button data-go="' + p + '">' + labels[p] + ' →</button>')
      .join('') +
    '</div>'
  );
}
function render() {
  const nav = ['home', 'projects', 'tasks', 'agents', 'more'];
  root.innerHTML =
    '<div class="shell"><header class="top"><div class="brand"><div class="mark">AW</div><div><div class="eyebrow">AI WORKSPACE</div><strong>COMMAND CENTER</strong></div></div><button class="ghost" data-action="refresh" aria-label="Обнови">↻ Обнови</button></header><main class="main"><div id="message" hidden></div><div id="view">' +
    (groups.includes(page)
      ? listPage(page)
      : page === 'reports'
        ? reports()
        : page === 'settings'
          ? settings()
          : page === 'more'
            ? more()
            : home()) +
    '</div><div class="status">Облак · версия ' +
    revision +
    ' · Ръчна комуникация</div></main></div><nav class="nav" aria-label="Основна навигация">' +
    nav
      .map(
        p =>
          '<button data-go="' +
          p +
          '" class="' +
          (p === page ||
          (p === 'more' &&
            ['files', 'finances', 'reports', 'settings'].includes(page))
            ? 'active'
            : '') +
          '"><span aria-hidden="true">' +
          icons[p] +
          '</span>' +
          labels[p] +
          '</button>'
      )
      .join('') +
    '</nav><dialog class="dialog" id="dialog"></dialog>';
}
function option(v, label, chosen) {
  return (
    '<option value="' +
    safe(v) +
    '" ' +
    (v === chosen ? 'selected' : '') +
    '>' +
    safe(label) +
    '</option>'
  );
}
function input(
  name,
  label,
  value = '',
  type = 'text',
  required = false,
  extra = ''
) {
  return (
    '<label>' +
    label +
    '<input name="' +
    name +
    '" type="' +
    type +
    '" value="' +
    safe(value) +
    '" ' +
    (required ? 'required ' : '') +
    extra +
    '></label>'
  );
}
function select(name, label, options, chosen) {
  return (
    '<label>' +
    label +
    '<select name="' +
    name +
    '">' +
    options.map(o => option(o[0], o[1], chosen)).join('') +
    '</select></label>'
  );
}
function names(values) {
  return values.map(v => [v, v]);
}
function refs(group) {
  return [['', '—'], ...data[group].map(x => [x.id, x.title])];
}
function edit(group, id) {
  if (busy) return;
  const x = data[group].find(v => v.id === id) || {};
  const dialog = document.querySelector('#dialog');
  const isNew = !id;
  let fields = input('title', 'Име', x.title, 'text', true, 'maxlength="180"');
  if (group === 'projects')
    fields +=
      select(
        'status',
        'Статус',
        names(['За актуализация', 'Активен', 'Пауза', 'Завършен']),
        x.status || 'За актуализация'
      ) + input('url', 'Папка в Google Drive (HTTPS)', x.url, 'url');
  if (group === 'tasks')
    fields +=
      select('project', 'Проект', refs('projects'), x.project || '') +
      select('agent', 'Изпълнител', refs('agents'), x.agent || '') +
      select('status', 'Статус', names(statuses), x.status || 'Нова') +
      select(
        'priority',
        'Приоритет',
        names(['Висок', 'Среден', 'Нисък']),
        x.priority || 'Среден'
      ) +
      input('url', 'Линк към резултата (HTTPS)', x.url, 'url');
  if (group === 'agents')
    fields +=
      input('role', 'Роля', x.role) +
      select(
        'status',
        'Режим',
        names(['Ръчно', 'Неактивен']),
        x.status || 'Ръчно'
      ) +
      input('url', 'Връзка към агента (HTTPS)', x.url, 'url');
  if (group === 'files')
    fields +=
      select('project', 'Проект', refs('projects'), x.project || '') +
      input('url', 'Линк към оригинала (HTTPS)', x.url, 'url', true);
  if (group === 'finances')
    fields +=
      select('type', 'Тип', names(['Приход', 'Разход']), x.type || 'Приход') +
      input(
        'amount',
        'Сума (EUR)',
        x.amountCents !== undefined ? (x.amountCents / 100).toFixed(2) : '',
        'number',
        true,
        'min="0.01" max="10000000" step="0.01"'
      ) +
      input('date', 'Дата', x.date || today(), 'date', true) +
      select(
        'status',
        'Статус',
        names(['Платено', 'Очаква се']),
        x.status || 'Платено'
      ) +
      select('project', 'Проект', refs('projects'), x.project || '');
  fields +=
    '<label>Бележки<textarea name="notes" maxlength="1600">' +
    safe(x.notes || '') +
    '</textarea></label>';
  dialog.innerHTML =
    '<form id="edit-form" data-group="' +
    group +
    '" data-id="' +
    safe(id || '') +
    '"><h2>' +
    (isNew ? 'Добави ' : 'Редактирай ') +
    singular[group] +
    '</h2><div class="field-grid">' +
    fields +
    '</div><p id="form-error" role="alert"></p><footer><button type="button" data-action="cancel">Отказ</button><button type="submit" class="primary">Запази</button></footer></form>';
  dialog.showModal();
}
async function save(next) {
  if (busy) throw Error('Записът е в ход.');
  busy = true;
  document
    .querySelectorAll('button[type="submit"]')
    .forEach(b => (b.disabled = true));
  try {
    const r = await api.put('/api/workspace', { revision, state: next });
    if (!Number.isInteger(r.data?.revision)) throw Error('Invalid response');
    data = r.data.state;
    revision = r.data.revision;
    return true;
  } finally {
    busy = false;
    document
      .querySelectorAll('button[type="submit"]')
      .forEach(b => (b.disabled = false));
  }
}
function copy() {
  return JSON.parse(JSON.stringify(data));
}
function go(p) {
  page = p;
  filter = '';
  taskStatus = '';
  render();
  window.scrollTo(0, 0);
}
function download(filename, content, type) {
  const u = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = u;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
async function action(btn) {
  const a = btn.dataset.action,
    group = btn.dataset.group,
    id = btn.dataset.id;
  if (a === 'login') {
    btn.disabled = true;
    try {
      await auth.signInWithRedirect();
    } catch (e) {
      btn.disabled = false;
      notify('Входът не успя. Опитай отново.', true);
    }
    return;
  }
  if (a === 'logout') {
    try {
      await auth.signOut();
      data = blank();
      user = null;
      lockScreen();
    } catch (e) {
      notify(errorText(e), true);
    }
    return;
  }
  if (a === 'refresh') {
    try {
      await load();
      render();
      notify('Обновено от облака.');
    } catch (e) {
      notify(errorText(e), true);
    }
    return;
  }
  if (a === 'add' || a === 'edit') {
    edit(group, id);
    return;
  }
  if (a === 'cancel') {
    document.querySelector('#dialog').close();
    return;
  }
  if (a === 'import') {
    document.querySelector('#import-file').click();
    return;
  }
  if (a === 'install' && installEvent) {
    await installEvent.prompt();
    installEvent = null;
    render();
    return;
  }
  if (a === 'backup') {
    download(
      'AI_WORKSPACE_BACKUP.json',
      JSON.stringify(data, null, 2),
      'application/json'
    );
    return;
  }
  if (a === 'report') {
    const t = totals(reportMonth);
    const lines = [
      'AI WORKSPACE — отчет',
      reportMonth,
      'Приходи: ' + money(t.income),
      'Разходи: ' + money(t.expense),
      'Баланс: ' + money(t.net),
      'Очаквани приходи: ' + money(t.pending),
      'Задачи (текущо):',
      ...statuses.map(
        s => s + ': ' + data.tasks.filter(x => x.status === s).length
      ),
      ...data.projects.map(
        p =>
          p.title +
          ': ' +
          data.tasks.filter(x => x.project === p.id && completed(x)).length +
          '/' +
          data.tasks.filter(x => x.project === p.id).length
      ),
    ];
    download(
      'AI_WORKSPACE_REPORT_' + reportMonth + '.txt',
      lines.join('\n'),
      'text/plain;charset=utf-8'
    );
    return;
  }
  if (a === 'done' || a === 'delete') {
    const next = copy();
    if (a === 'done') {
      const t = next.tasks.find(x => x.id === id);
      if (!t) return;
      t.status = 'Готова';
    } else {
      if (
        !confirm(
          'Да изтрия ли този запис? Оригиналните файлове в Drive няма да бъдат засегнати.'
        )
      )
        return;
      next[group] = next[group].filter(x => x.id !== id);
      if (group === 'projects')
        for (const g of ['tasks', 'files', 'finances'])
          next[g].forEach(x => {
            if (x.project === id) x.project = '';
          });
      if (group === 'agents')
        next.tasks.forEach(x => {
          if (x.agent === id) x.agent = '';
        });
    }
    try {
      await save(next);
      render();
      notify('Промяната е запазена.');
    } catch (e) {
      notify(errorText(e), true);
    }
  }
}
root.addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.go) {
    go(btn.dataset.go);
    return;
  }
  if (btn.dataset.action) {
    e.preventDefault();
    action(btn).catch(err => notify(errorText(err), true));
  }
});
root.addEventListener('input', e => {
  if (e.target.id === 'filter') {
    filter = e.target.value;
    document.querySelector('#results').innerHTML = listItems(page);
  }
});
root.addEventListener('change', async e => {
  if (e.target.id === 'task-status') {
    taskStatus = e.target.value;
    document.querySelector('#results').innerHTML = listItems(page);
  }
  if (e.target.id === 'report-month') {
    reportMonth = e.target.value || monthNow();
    render();
  }
  if (e.target.id === 'import-file') {
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 190000) throw Error('Файлът е твърде голям.');
      const incoming = JSON.parse(await file.text());
      if (
        incoming.schema !== 1 ||
        !groups.every(g => Array.isArray(incoming[g]))
      )
        throw Error('Невалиден архив. Използвай AI_WORKSPACE_IMPORT.json.');
      const next = copy();
      let count = 0;
      for (const g of groups) {
        const known = new Set(next[g].map(x => x.id));
        for (const row of incoming[g])
          if (row && typeof row.id === 'string' && !known.has(row.id)) {
            known.add(row.id);
            next[g].push(row);
            count++;
          }
      }
      if (!count) {
        notify('Няма нови записи за импорт.');
        return;
      }
      if (
        !confirm(
          'Добавяне на ' + count + ' нови записа без презаписване. Продължи?'
        )
      )
        return;
      await save(next);
      go('home');
      notify('Импортът е завършен: ' + count + ' нови записа.');
    } catch (err) {
      notify(
        err instanceof SyntaxError
          ? 'JSON файлът не е валиден.'
          : err?.response
            ? errorText(err)
            : err?.message || 'Импортът не успя.',
        true
      );
    } finally {
      e.target.value = '';
    }
  }
});
root.addEventListener('submit', async e => {
  if (e.target.id !== 'edit-form') return;
  e.preventDefault();
  if (busy) return;
  const form = e.target,
    group = form.dataset.group,
    id = form.dataset.id,
    entry = Object.fromEntries(new FormData(form)),
    next = copy(),
    err = form.querySelector('#form-error');
  try {
    entry.title = entry.title.trim();
    if (!entry.title) throw Error('Името е задължително.');
    if (entry.url && !link(entry.url))
      throw Error('Използвай валиден HTTPS линк.');
    if (group === 'finances') {
      entry.amountCents = Math.round(Number(entry.amount) * 100);
      delete entry.amount;
      if (!Number.isSafeInteger(entry.amountCents) || entry.amountCents <= 0)
        throw Error('Въведи положителна сума.');
    }
    entry.id = id || crypto.randomUUID();
    const i = next[group].findIndex(x => x.id === entry.id);
    if (i < 0) next[group].push(entry);
    else next[group][i] = entry;
    await save(next);
    render();
    notify('Запазено в облака.');
  } catch (ex) {
    err.textContent = ex?.response
      ? errorText(ex)
      : ex?.message || 'Записът не успя.';
  }
});
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvent = e;
});
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch(() => {});
start();

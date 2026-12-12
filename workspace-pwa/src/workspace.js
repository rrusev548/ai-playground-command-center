import { remoteAction, remoteView, resetPort } from './remote.js';
import { localize } from './language.js';
import './styles.css';
import {
  e,
  btn,
  link,
  icon,
  opts,
  select,
  names,
  empty,
  stamp,
  download,
  csv,
  groups,
  normalize,
  merge,
} from './ui.js';
import { read, signIn, signOut, put, drive, backup } from './auth.js';
import { today, find, work, done, tests, brief, statuses, priorities, progress } from './tasks.js';
import { chart, matches, cents, euro, kinds } from './finance.js';
import { range, events, ics } from './calendar.js';
import { report } from './reports.js';
import { form, details } from './forms.js';
import { dashboard, metrics } from './dashboard.js';
import { directory, catalog } from './agents.js';
import { conversation } from './channels.js';
import { driveView } from './files.js';
import { alerts } from './notifications.js';
import { related } from './projects.js';
const $ = (s) => document.querySelector(s),
  root = $('#app');
names.ports = 'MCP агенти';
const nav = ['home', 'projects', 'tasks', 'agents', 'more'];
let d,
  rev,
  page = 'home',
  id = '',
  reply = '',
  f,
  busy = false,
  cloud,
  path = [],
  editing,
  pending,
  installer;
const defaults = () => ({
  date: today(),
  period: 'month',
  month: today().slice(0, 7),
  mode: 'list',
});
const rows = (k) => d[k].filter((x) => !x.archived);
const name = (k, key) => find(d[k], key)?.title || '';
const current = () => id && find(d[page], id);
function warn(err) {
  const s = err?.response?.status;
  const msg =
    {
      409: 'Има по-нова версия. Обнови преди нов запис.',
      403: 'Достъпът е отказан.',
      429: 'Достигнат лимит. Операцията е спряна.',
    }[s] ||
    err?.response?.data?.error ||
    (!err.response && err.message) ||
    'Неуспешна връзка. Обнови и провери данните.';
  const el = $('dialog[open] output') || $('output');
  if (el) el.textContent = msg;
}
function lock() {
  resetPort();
  d = null;
  rev = null;
  cloud = null;
  path = [];
  pending = editing = null;
  id = reply = '';
  page = 'home';
  f = defaults();
  root.innerHTML = `<main class="lock"><section class="panel"><div class="brand">${icon('more')} AI WORKSPACE</div><h1>Command Center</h1><p>Лично пространство · достъп само за собственика</p>${btn('login', 'Вход в приложението', 'primary')} ${btn('logout', 'Изход / смени акаунта', 'text')}<output></output></section></main>`;
}
const params = new URLSearchParams(location.search);
const callback =
  params.has('code') &&
  params.has('state') &&
  params.get('scope')?.includes('drive.metadata.readonly');
if (callback) history.replaceState(null, '', '/');
async function load(initial = false) {
  const r = await read();
  if (!r) return lock();
  if (
    !Number.isSafeInteger(r.revision) ||
    (!r.state && r.revision !== 0) ||
    (r.state && ![1, 2].includes(r.state.schema))
  )
    throw Error('Неподдържана версия');
  d = normalize(r.state);
  rev = r.revision;
  if (initial && callback) {
    go('drive');
    cloud = await drive('finish', { code: params.get('code'), state: params.get('state') });
    await sync();
  }
  render();
}
async function save(next) {
  const r = await put(rev, next);
  if (r.revision !== rev + 1 || !r.state) throw Error('Обнови за проверка на записа.');
  d = normalize(r.state);
  rev = r.revision;
  pending = editing = null;
  reply = '';
  render();
}
function go(k, focus = '', filter = {}) {
  if (k !== 'ports') resetPort();
  page = k;
  id = focus;
  reply = '';
  f = { ...defaults(), ...filter };
  render();
  scrollTo(0, 0);
}
const log = (items) =>
  items
    .map((x) =>
      btn(
        'open:' + x.k + ':' + x.id,
        `<small>${stamp(x.at)} · ${e(x.action)}</small>${e(x.title)} ${e(x.status)}`,
        'item',
      ),
    )
    .join('') || empty;
function card(k, x) {
  const tasks = k === 'projects' ? work(d).filter((t) => t.project === x.id) : [];
  const desc = [
    name('projects', x.project),
    name('agents', x.agent),
    x.priority,
    x.due || x.date,
    x.role,
    x.type,
    x.amountCents && euro(x.amountCents),
    tasks.length ? progress(tasks) + '%' : '',
    x.template ? 'Шаблон' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return `<article class="card">${btn('open:' + k + ':' + x.id, `<span class="glyph">${icon(k)}</span><span class="grow"><b>${e(x.title)}</b><small>${e(desc)}</small></span>${icon('arrow')}`, 'open')}${k === 'tasks' ? `<select aria-label="Статус" data-status="${e(x.id)}">${opts(statuses, done(x) ? 'Готова' : x.status)}</select>` : x.status ? '<small>' + e(x.status) + '</small>' : ''}</article>`;
}
function detail(k, x) {
  const sub =
    k === 'tasks'
      ? `<small>${e(x.id)} · ${stamp(x.created)}</small>${(x.checklist || '')
          .split('\n')
          .map((line, i) =>
            line ? btn('check:' + i, e(line.startsWith('✓ ') ? line : '○ ' + line), 'item') : '',
          )
          .join('')}${d.files
          .filter((y) => !y.archived && (y.task === x.id || y.id === x.file))
          .map((y) => card('files', y))
          .join('')}${btn('duplicate', 'Дублирай')}${btn('copy', 'Копирай задание')}`
      : '';
  return `${btn('go:' + k, '← ' + names[k], 'text')}<h1>${e(x.title)}</h1><div class="row">${btn('edit', 'Редактирай', 'primary')}${btn('toggle', x.archived ? 'Възстанови' : 'Архивирай')}${link(x.url, k === 'projects' ? 'Drive' : 'Отвори')}${link(x.github, 'GitHub')}${link(x.jetpost, 'Jetpost')}</div>
 ${k === 'channels' ? conversation(d, x, reply) : ''}
 ${k === 'agents' ? btn('copy', 'Копирай инструкции') + link(d.files.find((y) => /jetpost/i.test(y.title))?.url, 'Jetpost') : ''}
 ${sub}<section class="panel">${x.amountCents ? euro(x.amountCents) : ''}${details(x, d)}</section>
 ${['projects', 'agents'].includes(k) ? related(d, k, x, card) : ''}
 <h2>Дневник</h2>${log(d.history.filter((h) => (h.k === k && h.id === x.id) || d[h.k]?.some((y) => y.id === h.id && ((k === 'projects' && y.project === x.id) || (k === 'agents' && y.agent === x.id)))))}`;
}
const filterRef = (k) => select(k, d[k + 's'], f[k], names[k + 's']);
const period = () =>
  `<div class="filters"><input aria-label="Дата" data-filter="date" type="date" value="${e(f.date)}"><select data-filter="period">${opts(
    [
      { id: 'day', title: 'Ден' },
      { id: 'week', title: 'Седмица' },
      { id: 'month', title: 'Месец' },
    ],
    f.period,
  )}</select>${filterRef('project')}</div>`;
const agenda = () =>
  events(d).filter(
    (x) => range(f.date, f.period)(x.date) && (!f.project || x.project === f.project),
  );
const query = () => `<input id="q" type="search" placeholder="Търсене…" value="${e(f.q)}">`;
const contains = (x) =>
  !f.q || Object.values(x).join(' ').toLowerCase().includes(f.q.toLowerCase());
function list(k) {
  let arr = rows(k).filter(contains),
    controls = query(),
    extra = '';
  if (k === 'agents') controls += btn('go:ports', 'MCP агенти', 'primary') + catalog(d);
  if (k === 'channels') controls += btn('go:ports', 'MCP агенти', 'primary');
  if (k === 'channels')
    controls +=
      '<p>Ръчно · само собственикът публикува. Добави участници за личен или групов разговор.</p>' +
      (!arr.some((c) => c.id === 'general') && !find(d.channels, 'general')
        ? btn('general', 'Създай общ канал')
        : '');
  if (k === 'projects' && f.metric) arr = arr.filter((x) => x.status === 'Активен');
  if (k === 'files') controls += btn('go:drive', 'Google Drive');
  if (['finances', 'files'].includes(k)) {
    const categories = [...new Set(arr.map((x) => x.category).filter(Boolean))];
    if (categories.length) controls += select('category', categories, f.category, 'Категория');
    if (f.category) arr = arr.filter((x) => x.category === f.category);
  }
  if (['files', 'finances', 'tasks', 'channels'].includes(k)) {
    controls += '<div class="filters">' + filterRef('project');
    arr = arr.filter((x) => !f.project || x.project === f.project);
    if (k === 'tasks') {
      controls +=
        filterRef('agent') +
        select('status', statuses, f.status, 'Статус') +
        select('priority', priorities, f.priority, 'Приоритет') +
        `<input type="date" aria-label="Срок" data-filter="due" value="${e(f.due)}">`;
      arr = arr.filter(
        (x) =>
          (f.mode === 'templates' ? x.template : !x.template) &&
          (!f.metric || tests[f.metric](x)) &&
          ['status', 'priority', 'due', 'agent'].every(
            (key) => !f[key] || f[key] === (key === 'status' && done(x) ? 'Готова' : x[key]),
          ),
      );
      extra =
        '<div class="row">' +
        Object.entries({ list: 'Списък', board: 'Канбан', calendar: 'Дати', templates: 'Шаблони' })
          .map(([v, t]) => btn('mode:' + v, t, f.mode === v ? 'on' : ''))
          .join('') +
        '</div>';
    }
    if (k === 'finances') {
      controls +=
        `<input type="month" data-filter="month" value="${e(f.month)}">` +
        select(
          'kind',
          Object.entries(kinds).map(([id, title]) => ({ id, title })),
          f.kind,
          'Всички',
        );
      arr = arr.filter((x) => x.date.startsWith(f.month) && matches(x, f.kind));
      extra = chart(arr);
    }
    controls += '</div>';
  }
  if (f.metric) controls += btn('go:' + k, (metrics[f.metric] || 'Активни проекти') + ' ×');
  const batches =
    f.mode === 'board'
      ? statuses
      : f.mode === 'calendar'
        ? [...new Set(arr.map((x) => x.due || 'Без срок'))].sort()
        : null;
  return (
    controls +
    extra +
    (batches
      ? batches
          .map((b) => {
            const batch = arr.filter(
              (x) =>
                b === (f.mode === 'board' ? (done(x) ? 'Готова' : x.status) : x.due || 'Без срок'),
            );
            return `<h2>${e(b)} · ${batch.length}</h2>${batch.map((x) => card(k, x)).join('')}`;
          })
          .join('')
      : arr.map((x) => card(k, x)).join('') || empty)
  );
}
function settings() {
  return `${btn('language', 'Български / English')}<section class="panel"><h2>Архив · v${rev}</h2><p>Преди запис се пази предходната версия. JSON съдържа лични данни. Пази го на сигурно място.</p>${btn('json', 'Изтегли JSON', 'primary')}<label>Възстанови или импортирай<input id="import" type="file" accept=".json,application/json"></label><label>Предишна версия<input type="number" id="version" min="1" value="${Math.max(1, rev - 1)}"></label>${btn('prior', 'Преглед на архив')}</section><section class="panel"><h2>Android</h2><p>В Chrome отвори менюто ⋮ → Добавяне към началния екран → Инсталиране. Достъпът до данните изисква интернет.</p>${installer ? btn('install', 'Инсталирай') : ''}${btn('logout', 'Изход')}</section>`;
}
function view() {
  if (current()) return detail(page, current());
  if (page === 'home') return dashboard(d, card, log);
  const heading = `<div class="row between"><h1>${names[page]}</h1>${groups.includes(page) ? btn('new:' + page, icon('add') + 'Добави', 'primary') : ''}</div>`;
  const pages = {
    ports: remoteView,
    more: () =>
      [
        'channels',
        'ports',
        'files',
        'drive',
        'finances',
        'events',
        'reports',
        'alerts',
        'history',
        'archive',
        'settings',
      ]
        .map((k) => btn('go:' + k, icon(k) + names[k] + icon('arrow'), 'menu'))
        .join(''),
    alerts: () => alerts(d, card, rev),
    history: () => log(d.history),
    settings,
    drive: () => driveView(cloud, path),
    reports: () =>
      period() +
      filterRef('agent') +
      '<pre>' +
      e(report(d, f)) +
      '</pre>' +
      btn('copyReport', 'Копирай') +
      btn('txt', 'Изтегли'),
    events: () =>
      period() +
      btn('ics', 'Експорт ICS') +
      (agenda()
        .map((x) =>
          btn(
            'open:' + x.k + ':' + x.id,
            '<small>' + x.date + ' · ' + names[x.k] + '</small>' + e(x.title),
            'item',
          ),
        )
        .join('') || empty),
    search: () =>
      query() +
      (groups
        .flatMap((k) =>
          d[k]
            .filter(contains)
            .map((x) =>
              k === 'messages' ? btn('open:channels:' + x.channel, e(x.notes), 'item') : card(k, x),
            ),
        )
        .join('') || empty),
    archive: () =>
      groups.flatMap((k) => d[k].filter((x) => x.archived).map((x) => card(k, x))).join('') ||
      empty,
  };
  return (
    heading +
    (pages[page] ? pages[page]() : list(page)) +
    (groups.includes(page) ? btn('csv', 'CSV · целият раздел', 'text') : '')
  );
}
function render() {
  if (!d) return;
  root.innerHTML = `<main><header><div class="brand">${icon('more')} AI WORKSPACE</div>${['search', 'alerts', 'refresh'].map((k) => `<button aria-label="${names[k] || 'Обнови'}" data-a="${k === 'refresh' ? k : 'go:' + k}">${icon(k)}</button>`).join('')}</header><output role="alert"></output><section id="view">${view()}</section><small>Облак · v${rev} · ръчно управление</small></main><nav>${nav.map((k) => btn('go:' + k, icon(k) + names[k], k === (nav.includes(page) ? page : 'more') ? 'on' : '')).join('')}</nav><dialog></dialog>`;
  localize(root);
}
function modal(html) {
  const el = $('dialog');
  el.innerHTML = html + '<output role="alert"></output>';
  localize(el);
  el.showModal();
}
function edit(k, x = {}, fresh = true) {
  editing = { k, x, fresh };
  modal(`<form id="edit"><h2>${names[k]}</h2>${form(d, k, x)}</form>`);
}
function preview(data) {
  pending = merge(d, data);
  const { adds, updates } = pending;
  modal(
    `<h2>Преглед</h2><p>Нови · ${adds.length}\n${e(adds.join('\n'))}</p><p>Конфликти за промяна · ${updates.length}\n${e(updates.join('\n'))}</p>${btn('cancel', 'Отказ')}${adds.length + updates.length ? btn('apply', 'Потвърди промените', 'primary') : ''}`,
  );
}
async function sync(nextPath = path, token = '') {
  const r = await drive('list', { path: nextPath, page: token });
  cloud = r;
  path = nextPath;
  render();
}
function finish(x, old) {
  if (done(x)) x.completed = old && done(old) ? old.completed || '' : today();
  else x.completed = '';
}
async function action([a, k, key]) {
  const x = current(),
    next = d && structuredClone(d);
  switch (a) {
    case 'language':
      localStorage.setItem('aw-language', document.documentElement.lang === 'en' ? 'bg' : 'en');
      return render();
    case 'login':
      return signIn();
    case 'logout':
      lock();
      return signOut();
    case 'refresh':
      if (page === 'ports') {
        await remoteAction('view');
        return render();
      }
      return load();
    case 'port':
      if (await remoteAction(k, key)) render();
      return;
    case 'go':
      if (k === 'ports') await remoteAction('view');
      return go(k);
    case 'open':
      return go(k, key);
    case 'metric':
      return go(k === 'projects' ? k : 'tasks', '', { metric: k });
    case 'money':
      return go('finances', '', { kind: k, month: f.month, project: f.project });
    case 'mode':
      f.mode = k;
      if (k === 'templates') f.metric = '';
      return render();
    case 'edit':
      return edit(page, x, false);
    case 'new':
      return edit(k, {
        ...(page === 'projects' && id && k !== 'projects' ? { project: id } : {}),
        ...(page === 'agents' && id ? { agent: id } : {}),
      });
    case 'general':
      return edit('channels', { id: 'general', title: 'Общ канал' });
    case 'cancel':
      return $('dialog').close();
    case 'preset': {
      const [title, role, url] = directory[k];
      return edit('agents', { title, role, url });
    }
    case 'duplicate':
      return edit('tasks', {
        ...x,
        id: '',
        created: '',
        completed: '',
        template: '',
        status: 'Нова',
        archived: '',
        title: x.title + ' · копие',
      });
    case 'toggle':
      find(next[page], id).archived = x.archived ? '' : today();
      await save(next);
      return go(page);
    case 'check': {
      const lines = x.checklist.split('\n');
      lines[k] = lines[k].startsWith('✓ ') ? lines[k].slice(2) : '✓ ' + lines[k];
      find(next.tasks, id).checklist = lines.join('\n');
      return save(next);
    }
    case 'copy':
    case 'copyReport': {
      const text =
        a === 'copyReport'
          ? report(d, f)
          : page === 'tasks'
            ? brief(d, x)
            : [
                x.title,
                x.role,
                x.specialty,
                ...work(d)
                  .filter((t) => t.agent === x.id && tests.active(t))
                  .map((t) => brief(d, t)),
              ].join('\n');
      try {
        await navigator.clipboard.writeText(text);
        $('output').textContent = 'Копирано';
      } catch {
        modal('<textarea>' + e(text) + '</textarea>' + btn('cancel', 'Назад'));
      }
      return;
    }
    case 'json':
      return download(
        'workspace-v' + rev + '.json',
        JSON.stringify({ ...d, revision: rev, exported: new Date().toISOString() }),
        'application/json',
      );
    case 'prior':
      return preview((await backup($('#version').value)).state);
    case 'apply':
      if (confirm('Добавяне и замяна на показаните записи?')) await save(pending.next);
      return;
    case 'csv':
      return download(page + '.csv', csv(d[page]), 'text/csv');
    case 'txt':
      return download('report.txt', report(d, f));
    case 'ics':
      return download('workspace.ics', ics(agenda()), 'text/calendar');
    case 'reply':
      reply = k;
      render();
      return $('#send textarea').focus();
    case 'mention':
      $('#send textarea').value += '@' + name('agents', k) + ' ';
      return $('#send textarea').focus();
    case 'convert': {
      const m = find(d.messages, k);
      return edit('tasks', {
        title: m.notes.slice(0, 100),
        description: m.notes,
        project: x.project,
        source: m.id,
        url: m.url,
      });
    }
    case 'sync':
      return sync();
    case 'up':
      return sync(path.slice(0, -1));
    case 'folder':
      return sync([...path, cloud.files[k].id]);
    case 'nextpage':
      return sync(path, cloud.next);
    case 'bookmark': {
      const y = cloud.files[k];
      return edit('files', { title: y.name, url: y.webViewLink, category: y.mimeType });
    }
    case 'disconnect':
      await drive('disconnect');
      cloud = null;
      path = [];
      return render();
    case 'oauth': {
      const r = await drive('start');
      if (new URL(r.url).origin === 'https://accounts.google.com') location.assign(r.url);
      return;
    }
    case 'install':
      return installer?.prompt();
  }
}
async function run(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (err) {
    if ([401, 403].includes(err.response?.status) && page !== 'drive') lock();
    warn(err);
  } finally {
    busy = false;
  }
}
root.onclick = (ev) => {
  const b = ev.target.closest('[data-a]');
  if (!b) return;
  ev.preventDefault();
  run(() => action(b.dataset.a.split(':')));
};
root.oninput = ({ target: t }) => {
  if (t.id === 'q') {
    f.q = t.value;
    const pos = t.selectionStart;
    $('#view').innerHTML = view();
    localize($('#view'));
    $('#q').focus({ preventScroll: true });
    $('#q').setSelectionRange(pos, pos);
  }
  if (t.id === 'driveSearch')
    document
      .querySelectorAll('[data-drive]')
      .forEach(
        (el) => (el.hidden = !el.dataset.drive.toLowerCase().includes(t.value.toLowerCase())),
      );
};
root.onchange = ({ target: t }) =>
  run(async () => {
    if (t.dataset.filter) {
      f[t.dataset.filter] = t.value || (t.dataset.filter === 'date' ? today() : '');
      render();
    }
    if (t.dataset.status) {
      const next = structuredClone(d),
        x = find(next.tasks, t.dataset.status);
      x.status = t.value;
      finish(x, find(d.tasks, x.id));
      try {
        await save(next);
      } catch (err) {
        render();
        throw err;
      }
    }
    if (t.id === 'import' && t.files[0]) {
      const file = t.files[0];
      t.value = '';
      if (!file.name.toLowerCase().endsWith('.json')) throw Error('Избери JSON');
      if (file.size > 195000) throw Error('Голям архив');
      preview(JSON.parse(await file.text()));
    }
  });
root.onsubmit = (ev) => {
  ev.preventDefault();
  const formData = new FormData(ev.target),
    input = Object.fromEntries(formData);
  run(async () => {
    const next = structuredClone(d),
      now = new Date().toISOString();
    if (ev.target.id === 'send') {
      if (!input.notes.trim()) return;
      if (
        d.messages.some(
          (m) =>
            m.channel === id &&
            m.notes === input.notes.trim() &&
            Date.now() - Date.parse(m.created) < 15000,
        )
      )
        throw Error('Повторено съобщение');
      next.messages.push({
        ...input,
        title: input.notes.trim().slice(0, 100),
        id: crypto.randomUUID(),
        channel: id,
        reply,
        author: 'owner',
        created: now,
      });
      await save(next);
      $('#send')?.scrollIntoView();
      return;
    }
    const { k, x, fresh } = editing;
    const row = {
      ...x,
      ...input,
      id: x.id || crypto.randomUUID(),
      updated: now,
      created: fresh ? now : x.created || '',
    };
    if (!row.title.trim()) throw Error('Въведи име');
    if (
      k === 'agents' &&
      d.agents.some(
        (a) => a.id !== row.id && a.title.trim().toLowerCase() === row.title.trim().toLowerCase(),
      )
    )
      throw Error('Агентът съществува');
    if (k === 'channels') row.members = formData.getAll('members').join(',');
    if (k === 'finances') {
      if (row.type === 'Цел') row.status = 'Очаква се';
      row.amountCents = cents(row.amount);
      delete row.amount;
    }
    if (k === 'tasks') finish(row, fresh ? null : x);
    if (fresh) next[k].push(row);
    else next[k][next[k].findIndex((y) => y.id === row.id)] = row;
    await save(next);
    if (fresh) go(k, row.id);
  });
};
window.addEventListener('beforeinstallprompt', (ev) => {
  ev.preventDefault();
  installer = ev;
});
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {
    if ($('output')) warn(Error('Офлайн екранът е недостъпен'));
  });
window.addEventListener('pageshow', (ev) => {
  if (ev.persisted) location.reload();
});
window.addEventListener('offline', () => {
  lock();
  warn(Error('Няма връзка. Обнови след свързване.'));
});
window.addEventListener('online', () => location.reload());
lock();
run(() => load(true));

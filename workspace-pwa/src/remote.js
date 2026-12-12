import { api } from '@appdeploy/client';
import { btn, e, stamp } from './ui.js';

const url = 'https://api-v2.appdeploy.ai/app/ai-workspace-command-center-q6gooc/api/mcp';
const agents = {
  grok: 'Slack xBot',
  claude: 'Claude',
  codex: 'Codex',
  cursor: 'Cursor',
  manus: 'Manus',
};
let state,
  agent = 'grok',
  fresh = '',
  timer;
const hex = (bytes) => Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join('');
function forget() {
  fresh = '';
  clearTimeout(timer);
  document.querySelector('#secretControls')?.remove();
}
export function resetPort() {
  forget();
  state = undefined;
  agent = 'grok';
}
export function remoteView() {
  const r = state;
  const picker =
    '<div class="row">' +
    Object.entries(agents)
      .map(([v, t]) => btn('port:choose:' + v, t, agent === v ? 'on' : ''))
      .join('') +
    '</div>';
  if (!r) return picker + btn('port:view', 'Зареди');
  if (!r.exists)
    return (
      picker +
      '<div class="panel"><h2>' +
      e(r.channel) +
      '</h2><p>Изолиран проект. Без достъп до останалите данни.</p>' +
      btn('port:create', 'Създай тестов канал', 'primary') +
      '</div>'
    );
  return (
    picker +
    `<div class="panel"><small>${e(r.project)} · Само ръчни заявки</small><h2>${e(r.channel)}</h2><p>${r.expires > Date.now() ? 'Разрешение до ' + stamp(r.expires) : 'Няма валиден достъп'}</p><div class="row">${btn('port:view', 'Обнови канала', 'primary')}${r.expires > Date.now() ? btn('port:revoke', 'Отнеми достъпа') : ''}</div>
 ${agent === 'grok' ? '<p>' + (r.proof ? 'COM-002 · Потвърден отговор № ' + r.proof : r.read ? 'Прочетено с токен · очаква се отговор' : 'COM-002 · няма потвърден отговор') + '</p>' : ''}</div>
 <details><summary>Настрой MCP достъп</summary>
 <p>Streamable HTTP · Remote HTTPS</p><code>${url}</code>${btn('port:url', 'Копирай URL')}
 <p>Разрешението обхваща само този канал и неговите задания. Издаването заменя предишния токен. Провери дали доставчикът споделя конектора с други агенти.</p>
 <label>Срок<select id="ttl"><option value="10">10 минути</option><option value="60">1 час</option><option value="1440">1 ден</option><option value="10080">7 дни</option></select></label>
 <label>Публичен SHA-256 отпечатък на агента<input id="fingerprint" maxlength="64" autocomplete="off" placeholder="64 hex символа · без токена"></label>
 ${btn('port:approve', 'Одобри отпечатъка')}
 <p>Или генерирай токен тук. Копирай го само в защитеното поле за Authorization на конкретния агент. След поставяне изчисти клипборда.</p>
 ${btn('port:issue', 'Генерирай нов токен')}</details>
 ${fresh ? '<div id="secretControls" class="panel">Достъпно до 60 секунди · без показване на екрана' + btn('port:copy', 'Копирай Bearer стойността', 'primary') + btn('port:clear', 'Изчисти клипборда') + '</div>' : ''}
 <h2>Съобщения</h2>${r.stream.items.map((m) => `<article class="panel"><small>№ ${m.seq} · ${m.author === 'owner' ? 'Собственик' : e(agents[agent])} · ${stamp(m.at)} ${m.reply ? '↳ ' + m.reply : ''}</small><p>${e(m.text)}</p></article>`).join('')}
 ${r.stream.next ? btn('port:older', 'По-стари съобщения') : ''}
 <label>Само за избрания агент<textarea id="portText" maxlength="1400" placeholder="Съобщение или задача"></textarea></label>
 <div class="row">${btn('port:post', 'Публикувай')}${btn('port:task', 'Възложи задача')}</div>
 <h2>Задания</h2>${r.jobs.map((j) => `<div class="panel"><small>${e(j.id)} · ${e(j.status)}</small><p>${e(j.title)}</p><p>${e(j.result)}</p></div>`).join('')}
 <h2>Дневник</h2>${r.audit.items.map((x) => `<p><small>${stamp(x.at)} · ${e(x.actor)} · ${e(x.action)}</small></p>`).join('')}
 ${r.audit.next ? btn('port:olderAudit', 'По-стари действия') : ''}`
  );
}
export async function remoteAction(action = 'view', target) {
  const value = (id) => document.getElementById(id)?.value;
  if (action === 'copy' && fresh) {
    await navigator.clipboard.writeText('Bearer ' + fresh);
    fresh = '';
    document.querySelector('#secretControls button')?.remove();
    return false;
  }
  if (action === 'clear') {
    await navigator.clipboard.writeText('');
    forget();
    return false;
  }
  if (action === 'url') {
    await navigator.clipboard.writeText(url);
    return false;
  }
  forget();
  if (action === 'choose') {
    agent = target;
    state = null;
    action = 'view';
  }
  const body = { agent, action, revision: state?.revision };
  if (action === 'older') {
    body.action = 'view';
    body.before = state.stream.next;
  }
  if (action === 'olderAudit') {
    body.action = 'view';
    body.auditBefore = state.audit.next;
  }
  if (action === 'post' || action === 'task') body.text = value('portText');
  let secret = '';
  if (action === 'issue' || action === 'approve') {
    if (
      !confirm(
        'Да разреша ли достъп до ' +
          state.channel +
          ' само за избрания срок? Предишният токен ще бъде отменен.',
      )
    )
      return false;
    body.action = 'issue';
    body.minutes = Number(value('ttl'));
    if (action === 'issue') {
      secret = 'aw1_' + hex(crypto.getRandomValues(new Uint8Array(32)));
      body.fingerprint = hex(
        new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))),
      );
    } else {
      body.fingerprint = value('fingerprint').trim();
      if (!/^[a-f0-9]{64}$/.test(body.fingerprint)) throw Error('Невалиден отпечатък');
    }
  }
  const response = await api.post('/api/agents', body);
  state = response.data;
  if (secret) {
    fresh = secret;
    timer = setTimeout(forget, 60000);
  }
  return true;
}
window.addEventListener('pagehide', forget);

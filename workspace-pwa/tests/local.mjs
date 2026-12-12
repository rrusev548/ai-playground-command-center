// Local integration harness only. No platform credentials or production requests.
import ts from 'typescript';
import fs from 'node:fs';
import { createServer } from 'node:http';
import assert from 'node:assert/strict';
import { totals, cents } from '../src/finance.js';
import { range, ics } from '../src/calendar.js';
import { progress } from '../src/tasks.js';
import { merge, normalize } from '../src/ui.js';
const files = {},
  records = new Map(),
  key = (k, id) => k + '/' + id;
const reply = (body, status = 200) => ({ body, status });
const sdk = {
  router: (r) => r,
  json: reply,
  error: (error, s) => reply({ error }, s),
  requireAuth: () => (ctx) => (!ctx.user ? reply({}, 401) : undefined),
  requireRole: (role) => (ctx) => (ctx.role !== role ? reply({}, 403) : undefined),
  secrets: { listSecretNames: async () => [] },
  db: {
    get: async (k, ids) => ids.map((id) => structuredClone(records.get(key(k, id)))),
    tx: {
      add: async (k, rows) =>
        rows.map((x) => {
          const i = key(k, x.id);
          if (records.has(i)) return null;
          records.set(i, structuredClone(x));
          return x.id;
        }),
      update: async (k, rows) =>
        rows.map((x) => {
          const i = key(k, x.id);
          if (records.get(i)?.revision !== x.if.revision) return false;
          records.set(i, structuredClone(x.record));
          return true;
        }),
    },
  },
};
// Model lazy writes and atomic failure for the fixture.
for (const [method, run] of Object.entries(sdk.db.tx)) {
  sdk.db.tx[method] = (...args) => ({
    then: (resolve, reject) => run(...args).then(resolve, reject),
  });
}
sdk.db.transact = async (ops) => {
  const old = structuredClone(records);
  try {
    for (const op of ops) if ((await op).some((x) => !x)) throw Error('Conflict');
  } catch (err) {
    records.clear();
    for (const [k, v] of old) records.set(k, v);
    throw err;
  }
};
function compile(name) {
  if (name === '@appdeploy/sdk') return sdk;
  if (files[name]) return files[name];
  const code = fs.readFileSync('backend/' + name + '.ts', 'utf8');
  const out = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const result = {};
  Function('exports', 'require', out.outputText)(result, compile);
  return (files[name] = result);
}
const { handler } = compile('./index'),
  { validate } = compile('./model'),
  { dispatch } = compile('./gateway');
async function invoke(method, body, userId = 'A', role = 'owner', query = {}, headers = {}) {
  for (const step of handler[method]) {
    const r = await step({
      body,
      user: userId ? { userId } : null,
      role,
      query,
      event: { headers },
    });
    if (r) return r;
  }
}
const route = 'PUT /api/workspace',
  get = 'GET /api/workspace';
const legacy = {
  schema: 1,
  projects: [{ id: 'p', title: 'QA', status: 'Активен' }],
  agents: [{ id: 'bot', title: 'QA Agent', status: 'Ръчно' }],
  tasks: [
    { id: 't', project: 'p', title: 'First', agent: 'bot', priority: 'Висок', status: 'Нова' },
  ],
  finances: [],
  files: [],
};
if (process.argv[2]) {
  const data = validate(JSON.parse(fs.readFileSync(process.argv[2])));
  assert.equal(data.tasks.length, 10);
  assert.equal(data.projects.length, 5);
  assert.equal(data.tasks.filter((t) => t.status === 'Нова').length, 9);
  console.log('Legacy import validated');
}
for (const path of Object.keys(handler).filter(
  (p) => !p.includes('healthcheck') && !p.endsWith('/mcp'),
)) {
  assert.equal((await invoke(path, {}, '')).status, 401);
  assert.equal((await invoke(path, {}, 'A', 'guest')).status, 403);
}
const state = validate(legacy);
assert.equal(merge(normalize(legacy), legacy).adds.length, 0);
assert.throws(() => validate({ ...state, projects: [...state.projects, ...state.projects] }));
assert.throws(() =>
  validate({ ...state, files: [{ id: 'a', title: 'a', url: 'javascript:alert(1)' }] }),
);
assert.throws(() => validate({ ...state, events: [{ id: 'a', title: 'a', date: '2026-02-29' }] }));
assert.equal((await invoke(route, { revision: 0, state })).status, 200);
assert.equal((await invoke(get, null, 'B')).body.state, null);
assert.equal((await invoke(route, { revision: 1, state: normalize() })).status, 400);
const both = await Promise.all(
  [1, 2].map(() => invoke(route, { revision: 1, state: structuredClone(state) })),
);
assert.deepEqual(both.map((x) => x.status).sort(), [200, 409]);
assert.equal(
  (await invoke('GET /api/backup', null, 'A', 'owner', { revision: '1' })).body.state.tasks.length,
  1,
);
assert.equal((await invoke('GET /api/backup', null, 'B', 'owner', { revision: '1' })).status, 404);
assert.equal((await invoke('POST /api/mcp', {})).status, 401);
assert.equal((await invoke('GET /api/mcp', {})).status, 405);
await (await import('./ports.mjs')).testPorts(invoke, records);
assert.equal((await invoke('POST /api/drive', {})).body.configured, false);
const g = {
  agent: 'bot',
  projects: ['p'],
  permissions: compile('./gateway').tools,
  expires: Date.now() + 1e5,
  revoked: false,
};
state.channels.push({ id: 'c', title: 'QA', members: 'bot', project: 'p' });
const args = { channel: 'c', text: 'Hi', requestId: 'xyzabc123456', task: 't' };
const n = dispatch(state, g, 'send_message', args).next;
assert.equal(dispatch(n, g, 'send_message', args).value.duplicate, true);
assert.throws(() => dispatch(state, { ...g, revoked: true }, 'get_my_tasks', {}));
assert.throws(() => dispatch(state, { ...g, projects: [] }, 'acknowledge_task', args));
assert.throws(() => dispatch(state, g, 'update_task_status', { ...args, status: 'Готова' }));
assert.equal(dispatch(state, g, 'acknowledge_task', args).next.tasks[0].status, 'В работа');
assert.equal(progress([{ status: 'Готово' }, { status: 'Нова' }]), 50);
assert.equal(cents('9,99'), 999);
assert.throws(() => cents('0.009'));
assert.deepEqual(
  totals(
    [
      ['Приход', 'Платено', 123],
      ['Приход', 'Очаква се', 50],
      ['Разход', 'Платено', 11],
    ].map(([type, status, amountCents]) => ({ type, status, amountCents })),
  ),
  { net: 112, cost: 11, income: 123, expected: 50 },
);
assert(range('2026-01-01', 'week')('2025-12-29'));
assert(!range('2026-01-01', 'month')('2025-12-29'));
assert(!ics([{ title: 'x\nBEGIN:VEVENT', date: '2026-12-12' }]).includes('x\nBEGIN'));
if (process.env.QA_SERVE) {
  records.clear();
  records.set('workspace_state/A', { revision: 1, state: legacy });
  createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      let text = '';
      for await (const b of req) text += b;
      const r = await invoke(
        req.method + ' ' + url.pathname,
        text ? JSON.parse(text) : {},
        'A',
        'owner',
        Object.fromEntries(url.searchParams),
      );
      res.writeHead(r.status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(r.body));
      return;
    }
    const path = 'dist' + (url.pathname === '/' ? '/index.html' : url.pathname);
    if (!/^dist\/[\w./-]+$/.test(path) || path.includes('..') || !fs.existsSync(path)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': {
        js: 'application/javascript',
        css: 'text/css',
        html: 'text/html',
        json: 'application/json',
        png: 'image/png',
        svg: 'image/svg+xml',
      }[path.split('.').pop()],
    });
    res.end(fs.readFileSync(path));
  }).listen(8112, '127.0.0.1');
}
const old = sdk.secrets;
sdk.secrets = {
  listSecretNames: async () => [
    'DRIVE_CLIENT_ID',
    'DRIVE_CLIENT_SECRET',
    'DRIVE_EMAIL',
    'DRIVE_VAULT_KEY',
  ],
  readSecret: async () => crypto.randomUUID(),
};
records.set('workspace_oauth/A', { expires: Date.now() - 1 });
assert.equal((await invoke('POST /api/drive', { action: 'list', path: [] })).body.connected, false);
sdk.secrets = old;
assert.equal(totals([{ type: 'Цел', amountCents: 100, status: 'Очаква се' }]).expected, 0);
const restore = merge(normalize(state), {
  ...state,
  projects: [{ ...state.projects[0], title: 'New' }],
});
assert.equal(restore.updates.length, 1);
assert.equal(restore.next.projects[0].title, 'New');
console.log('All local assertions passed');

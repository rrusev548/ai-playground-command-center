import { db, error, json } from '@appdeploy/sdk';

// Each principal has an independent project, message stream and queue.
// The external surface has no route into workspace_state.
export const profiles: Record<string, string> = {
  grok: 'GROK-BOT-TEST',
  claude: 'CLAUDE-TEST',
  codex: 'CODEX-TEST',
  cursor: 'CURSOR-TEST',
  manus: 'MANUS-TEST',
};
export type Job = { id: string; title: string; status: string; result?: string };
export type Port = {
  key: string;
  agent: string;
  project: string;
  channel: string;
  revision: number;
  seq: number;
  ownerTurn: number;
  answered: number;
  grant: string;
  expires: number;
  bucket: number;
  calls: number;
  writes: number;
  jobs: Job[];
  challenge: string;
  readGrant: string;
  proof: number;
};
export type Message = { seq: number; author: string; text: string; reply: number; at: string };
export const rooms = 'agent_ports',
  keys = 'agent_bindings',
  messages = 'agent_messages',
  logs = 'agent_audit',
  receipts = 'agent_receipts';
export const at = () => new Date().toISOString();
export const digest = async (value: string) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('');
export async function one<T>(table: string, id: string) {
  return (await db.get<T>(table, [id], { consistent: true }))[0];
}
export function check(value: unknown): asserts value {
  if (!value) throw Error('Rejected');
}
export const recordId = (r: Port, n: number) => r.key + '_' + n;
export async function page(r: Port, table: string, before?: number, limit = 15) {
  const max = table === messages ? r.seq : r.revision;
  const end = before === undefined ? max : before - 1;
  check(
    Number.isSafeInteger(end) &&
      end >= 0 &&
      end <= max &&
      Number.isInteger(limit) &&
      limit > 0 &&
      limit <= 25,
  );
  const count = Math.min(limit, end);
  const ids = Array.from({ length: count }, (_, i) => recordId(r, end - i));
  const items = ids.length ? await db.get<any>(table, ids, { consistent: true }) : [];
  return {
    items: items.filter(Boolean).map(({ id, ...rest }) => rest),
    next: end > count ? end - count + 1 : null,
  };
}
export function event(r: Port, actor: string, action: string) {
  return db.tx.add(logs, [
    { id: recordId(r, r.revision), actor, action, at: at(), revision: r.revision },
  ]);
}
export function message(r: Port, author: string, text: string, reply = 0) {
  r.seq++;
  if (author === 'owner') r.ownerTurn = r.seq;
  return db.tx.add(messages, [
    { id: recordId(r, r.seq), author, text, reply, at: at(), seq: r.seq },
  ]);
}
export function advance(r: Port) {
  const previous = r.revision++;
  return db.tx.update(rooms, [{ id: r.key, if: { revision: previous }, record: { ...r } }], {
    patch: true,
  });
}
export function clean(text: unknown, limit = 1400) {
  check(
    typeof text === 'string' &&
      text.trim() &&
      text.length <= limit &&
      !/aw1_[a-f0-9]{64}|Bearer\s+\S{12,}/i.test(text),
  );
  return text.trim();
}
export async function ownerPort(owner: string, b: any) {
  try {
    const agent = b?.agent;
    check(typeof agent === 'string' && Object.prototype.hasOwnProperty.call(profiles, agent));
    const key = await digest('agent:' + owner + ':' + agent);
    let r = await one<Port>(rooms, key);
    if (!r && b.action === 'create') {
      const challenge = crypto.randomUUID().slice(0, 12);
      r = {
        key,
        agent,
        channel: profiles[agent],
        project: 'sandbox-' + agent,
        revision: 1,
        seq: 0,
        ownerTurn: 0,
        answered: 0,
        expires: 0,
        grant: '',
        bucket: 0,
        calls: 0,
        writes: 0,
        jobs: [],
        challenge,
        readGrant: '',
        proof: 0,
      };
      if (agent === 'grok')
        r.jobs.push({
          id: 'COM-002',
          title: 'Прочети съобщението COM-002. Отговори в същия канал и предай резултат.',
          status: 'assigned',
        });
      const first = message(
        r,
        'owner',
        agent === 'grok'
          ? 'COM-002 · Потвърди получаването чрез reply_to_message с точния текст COM-002 ACK ' +
              challenge +
              ' и предай същия текст с submit_result.'
          : 'Тестов канал · ръчно управление',
      );
      await db.transact([
        db.tx.add(rooms, [{ id: key, ...r }]),
        first,
        event(r, 'owner', 'create'),
      ]);
    } else if (!r) return json({ exists: false, agent, channel: profiles[agent] });
    else if (!['view', 'create'].includes(b.action)) {
      if (b.revision !== r.revision) return error('Обнови канала преди запис.', 409);
      const ops = [];
      if (b.action === 'issue') {
        check(
          typeof b.fingerprint === 'string' &&
            /^[a-f0-9]{64}$/.test(b.fingerprint) &&
            [10, 60, 1440, 10080].includes(b.minutes),
        );
        r.grant = crypto.randomUUID();
        r.readGrant = '';
        r.expires = Date.now() + b.minutes * 60000;
        ops.push(
          db.tx.add(keys, [{ id: b.fingerprint, port: key, grant: r.grant, expires: r.expires }]),
        );
      } else if (b.action === 'revoke') {
        r.expires = 0;
        r.grant = '';
        r.readGrant = '';
      } else if (b.action === 'post') {
        ops.push(message(r, 'owner', clean(b.text)));
      } else if (b.action === 'task') {
        check(r.jobs.length < 40);
        r.jobs.push({ id: crypto.randomUUID(), title: clean(b.text, 240), status: 'assigned' });
      } else return error('Invalid operation', 400);
      await db.transact([advance(r), event(r, 'owner', b.action), ...ops]);
    }
    const [stream, audit] = await Promise.all([
      page(r, messages, b.before),
      page(r, logs, b.auditBefore),
    ]);
    return json({
      exists: true,
      agent,
      project: r.project,
      channel: r.channel,
      revision: r.revision,
      expires: r.expires,
      stream,
      audit,
      jobs: r.jobs,
      proof: r.proof,
      read: !!r.grant && r.readGrant === r.grant + '_' + r.ownerTurn,
    });
  } catch {
    return error('Грешка при заявката. Провери версията и отпечатъка.', 409);
  }
}
export async function authenticate(token: string) {
  if (!/^aw1_[a-f0-9]{64}$/.test(token)) return null;
  const binding = await one<{ port: string; grant: string; expires: number }>(
    keys,
    await digest(token),
  );
  if (!binding || !(binding.expires > Date.now())) return null;
  const r = await one<Port>(rooms, binding.port);
  if (
    !r ||
    !r.grant ||
    r.grant !== binding.grant ||
    r.expires <= Date.now() ||
    r.channel !== profiles[r.agent] ||
    r.project !== 'sandbox-' + r.agent
  )
    return null;
  return r;
}

import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
export async function testPorts(invoke, records) {
  const owner = async (action, options = {}, user = 'A') =>
    (await invoke('POST /api/agents', { action, agent: 'grok', ...options }, user)).body;
  let room = await owner('create');
  assert.equal(room.stream.items.length, 1);
  assert.equal(room.channel, 'GROK-BOT-TEST');
  assert.equal((await owner('view', {}, 'B')).exists, false);
  assert.equal((await owner('view', { agent: 'cursor' })).exists, false);
  const token = 'aw1_' + randomBytes(32).toString('hex');
  const fingerprint = createHash('sha256').update(token).digest('hex');
  room = await owner('issue', { fingerprint, minutes: 10, revision: room.revision });
  assert(room.expires > Date.now());
  const rpc = (method, params = {}, headers = {}, notification = false) =>
    invoke(
      'POST /api/mcp',
      { jsonrpc: '2.0', method, params, ...(notification ? {} : { id: 42 }) },
      null,
      null,
      {},
      { 'content-type': 'application/json', authorization: 'Bearer ' + token, ...headers },
    );
  assert.equal((await rpc('ping', {}, { origin: 'https://invalid.example' })).status, 403);
  assert.equal((await rpc('ping', {}, { authorization: 'Bearer ' + fingerprint })).status, 401);
  assert.equal(
    (await rpc('initialize', { protocolVersion: '2025-06-18' })).body.result.protocolVersion,
    '2025-06-18',
  );
  assert.equal((await rpc('notifications/initialized', {}, {}, true)).status, 202);
  assert.equal((await rpc('tools/list')).body.result.tools.length, 8);
  const call = async (name, args) =>
    (await rpc('tools/call', { name, arguments: args })).body.result;
  const channel = room.channel;
  const write = {
    channel,
    text: 'COM-002 ACK ' + room.stream.items[0].text.split('ACK ')[1].split(' ')[0],
    reply: 1,
    requestId: 'test_message_01',
  };
  assert((await call('get_messages', { channel: 'CLAUDE-TEST' })).isError);
  assert((await call('get_my_tasks', { project: 'unrelated' })).isError);
  assert((await call('reply_to_message', write)).isError);
  const read = await call('get_messages', { channel });
  assert(!read.isError);
  assert(!JSON.stringify(read).includes(fingerprint));
  assert(!JSON.stringify(read).includes('readGrant'));
  assert(!(await call('reply_to_message', write)).isError);
  assert(JSON.parse((await call('reply_to_message', write)).content[0].text).duplicate);
  assert((await call('reply_to_message', { ...write, requestId: 'other_message_id' })).isError);
  assert((await call('reply_to_message', { ...write, text: 'conflict' })).isError);
  assert(
    !(await call('submit_result', { task: 'COM-002', result: 'QA', requestId: 'test_result_01' }))
      .isError,
  );
  const first = JSON.parse((await call('get_messages', { channel, limit: 1 })).content[0].text);
  assert.equal(first.items[0].author, 'grok');
  assert.equal(
    JSON.parse((await call('get_messages', { channel, before: first.next })).content[0].text)
      .items[0].author,
    'owner',
  );
  room = await owner('view');
  assert.equal(room.proof, 2);
  assert.equal(room.jobs[0].status, 'review');
  assert(!JSON.stringify([...records]).includes(token));
  const time = Date.now;
  try {
    Date.now = () => time() + 700000;
    assert.equal((await rpc('ping')).status, 401);
  } finally {
    Date.now = time;
  }
  await owner('revoke', { revision: room.revision });
  assert.equal((await rpc('ping')).status, 401);
  console.log('Isolated agent port checks passed');
}

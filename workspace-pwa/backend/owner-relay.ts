import { db, error, json, secrets } from '@appdeploy/sdk';
import { table, type Saved } from './model';
import { dispatch, tools } from './gateway';
// Manual owner relay only. External calls cannot use this endpoint without
// a verified owner. Never forward a browser session to an MCP client.
export async function relay(owner: string, body: any) {
  try {
    if (!(await secrets.listSecretNames()).includes('WORKSPACE_DELEGATIONS'))
      return error('Manual mode', 403);
    const grants = JSON.parse(await secrets.readSecret('WORKSPACE_DELEGATIONS'));
    const grant = grants.find(
      (x: any) => x.agent === body.agent && !x.revoked && x.expires > Date.now(),
    );
    if (!grant) return error('Forbidden', 403);
    const req = body.rpc;
    if (req.jsonrpc !== '2.0' || !['number', 'string'].includes(typeof req.id))
      return error('Invalid request', 400);
    const ok = (result: any) => json({ jsonrpc: '2.0', id: req.id, result });
    if (req.method === 'initialize')
      return ok({
        protocolVersion: '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'workspace-manual', version: '1.0' },
      });
    if (req.method === 'ping') return ok({});
    if (req.method === 'tools/list')
      return ok({
        tools: tools
          .filter((name) => grant.permissions.includes(name))
          .map((name) => ({
            name,
            description: name.replaceAll('_', ' '),
            inputSchema: {
              type: 'object',
              properties: Object.fromEntries(
                ['project', 'task', 'channel', 'reply', 'text', 'status', 'url', 'requestId'].map(
                  (k) => [k, { type: 'string' }],
                ),
              ),
              additionalProperties: false,
            },
          })),
      });
    if (req.method !== 'tools/call') return error('Unknown method', 400);
    const [prior] = await db.get<Saved>(table, [owner], { consistent: true });
    if (!prior || prior.state.schema !== 2) return error('Refresh', 409);
    const { value, next } = dispatch(
      prior.state,
      grant,
      req.params.name,
      req.params.arguments || {},
    );
    if (next) {
      if (
        body.confirmRevision !== prior.revision ||
        new TextEncoder().encode(JSON.stringify(next)).length > 190000
      )
        return error('Confirm revision', 409);
      const id = owner + '_' + prior.revision;
      const [saved] = await db.tx.add('workspace_versions', [
        { id, revision: prior.revision, state: prior.state },
      ]);
      if (!saved) return error('Conflict', 409);
      const [ok] = await db.tx.update(
        table,
        [
          {
            id: owner,
            record: { state: next, revision: prior.revision + 1 },
            if: { revision: prior.revision },
          },
        ],
        { patch: true },
      );
      if (!ok) return error('Conflict', 409);
    }
    return ok({ content: [{ type: 'text', text: JSON.stringify(value) }] });
  } catch {
    return error('Denied', 403);
  }
}

import { db, secrets, error, json } from '@appdeploy/sdk';
import { table, type Saved } from './model';
const names = ['DRIVE_CLIENT_ID', 'DRIVE_CLIENT_SECRET', 'DRIVE_EMAIL', 'DRIVE_VAULT_KEY'];
const scope = 'https://www.googleapis.com/auth/drive.metadata.readonly';
const redirect_uri = 'https://ai-workspace-command-center-q6gooc.v2.appdeploy.ai/';
const enc = new TextEncoder();
const b64 = (b: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
const hash = (v: string) => crypto.subtle.digest('SHA-256', enc.encode(v));
const random = () => b64(crypto.getRandomValues(new Uint8Array(32)).buffer);
const vault = 'workspace_oauth';
type Vault = { iv: number[]; cipher: number[]; expires: number; nonce: string };
async function request(url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, redirect: 'error', signal: AbortSignal.timeout(5500) });
  if (!r.ok) throw Error('Google');
  return (await r.json()) as any;
}
export async function drive(id: string, input: unknown) {
  const b = input as any;
  try {
    if (b?.action === 'disconnect') {
      await db.delete(vault, [id]);
      return json({ connected: false });
    }
    const available = await secrets.listSecretNames();
    if (!names.every((n) => available.includes(n))) return json({ configured: false });
    const [client_id, client_secret, email, secret] = await Promise.all(
      names.map((n) => secrets.readSecret(n)),
    );
    if (secret.length < 32) return error('Провери ключа за шифроване.', 503);
    const key = await crypto.subtle.importKey(
      'raw',
      await hash(secret),
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt'],
    );
    const store = async (value: string, nonce: string, seconds: number) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const cipher = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: enc.encode(id) },
        key,
        enc.encode(value),
      );
      const record = {
        iv: Array.from(iv),
        cipher: Array.from(new Uint8Array(cipher)),
        expires: Date.now() + seconds * 1000,
        nonce,
      };
      await db.delete(vault, [id]);
      const [ok] = await db.tx.add(vault, [{ id, ...record }]);
      if (!ok) throw Error();
    };
    if (b?.action === 'start') {
      const verifier = random(),
        state = random();
      await store(verifier, state, 600);
      const query = new URLSearchParams({
        client_id,
        redirect_uri,
        response_type: 'code',
        scope,
        state,
        code_challenge: b64(await hash(verifier)),
        code_challenge_method: 'S256',
        prompt: 'select_account',
        access_type: 'online',
      });
      return json({ url: 'https://accounts.google.com/o/oauth2/v2/auth?' + query });
    }
    const [row] = await db.get<Vault>(vault, [id], { consistent: true });
    if (!row || row.expires < Date.now()) return json({ configured: true, connected: false });
    const decrypt = async () =>
      new TextDecoder().decode(
        await crypto.subtle.decrypt(
          { name: 'AES-GCM', iv: new Uint8Array(row.iv), additionalData: enc.encode(id) },
          key,
          new Uint8Array(row.cipher),
        ),
      );
    const google = (path: string, token: string) =>
      request('https://www.googleapis.com/drive/v3/' + path, {
        headers: { Authorization: 'Bearer ' + token },
      });
    if (b?.action === 'finish') {
      if (!row.nonce || b.state !== row.nonce || typeof b.code !== 'string' || b.code.length > 2048)
        return error('Невалидна сесия.', 403);
      const result = await request('https://oauth2.googleapis.com/token', {
        method: 'POST',
        body: new URLSearchParams({
          client_id,
          client_secret,
          code: b.code,
          redirect_uri,
          code_verifier: await decrypt(),
          grant_type: 'authorization_code',
        }),
      });
      if (!result.access_token || result.scope !== scope) throw Error();
      const user = await google('about?fields=user(emailAddress)', result.access_token);
      if (user.user.emailAddress.toLowerCase() !== email.toLowerCase())
        return error('Избери профила на AI Playground.', 403);
      await store(result.access_token, '', Math.min(3500, result.expires_in - 60));
      return json({ connected: true });
    }
    if (row.nonce) return json({ configured: true, connected: false });
    if (b?.action === 'status') return json({ configured: true, connected: true });
    if (
      b?.action !== 'list' ||
      !Array.isArray(b.path) ||
      b.path.length > 3 ||
      !b.path.every((v: any) => typeof v === 'string' && /^[\w-]{8,150}$/.test(v))
    )
      return error('Невалиден път.', 400);
    const [saved] = await db.get<Saved>(table, [id], { consistent: true });
    let parent = String(
      saved?.state.files.find((f) => f.title === 'Работно пространство')?.url,
    ).match(/^https:\/\/drive\.google\.com\/drive\/folders\/([\w-]{8,150})/i)?.[1];
    if (!parent) return error('Липсва връзка Работно пространство.', 400);
    const token = await decrypt();
    for (const child of b.path) {
      const meta = await google('files/' + child + '?fields=name,parents,trashed,mimeType', token);
      if (
        !meta.parents?.includes(parent) ||
        meta.trashed ||
        meta.mimeType !== 'application/vnd.google-apps.folder' ||
        /skill|скил/i.test(meta.name)
      )
        return error('Недостъпна папка.', 403);
      parent = child;
    }
    const query = new URLSearchParams({
      q: "'" + parent + "' in parents and trashed=false",
      fields: 'nextPageToken,files(id,name,mimeType,modifiedTime,webViewLink)',
      pageSize: '50',
      orderBy: 'modifiedTime desc',
    });
    if (typeof b.page === 'string' && b.page.length < 2048 && b.page)
      query.set('pageToken', b.page);
    const result = await google('files?' + query, token);
    return json({
      connected: true,
      files: result.files.filter((x: any) => !/skill|скил/i.test(x.name)),
      next: result.nextPageToken || '',
      at: new Date().toISOString(),
    });
  } catch {
    return error('Drive не отговори. Провери достъпа или влез отново.', 502);
  }
}

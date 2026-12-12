export const auth = { getUser: async () => ({}), signOut: async () => {} };
const call = async (method, url, data) => {
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await r.json();
  if (!r.ok) throw { response: { status: r.status, data: result } };
  return { data: result };
};
export const api = {
  get: (url, c) => call('GET', url + (c ? '?' + new URLSearchParams(c.params) : '')),
  put: (u, v) => call('PUT', u, v),
  post: (u, v) => call('POST', u, v),
};

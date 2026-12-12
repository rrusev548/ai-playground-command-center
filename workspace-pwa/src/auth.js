import { auth, api } from '@appdeploy/client';
export const signIn = () => auth.signInWithRedirect();
export const signOut = () => auth.signOut();
export async function read() {
  if (!(await auth.getUser())) return null;
  return (await api.get('/api/workspace')).data;
}
export const put = async (revision, state) =>
  (await api.put('/api/workspace', { revision, state })).data;
export const backup = async (revision) =>
  (await api.get('/api/backup', { params: { revision } })).data;
export const drive = async (action, options = {}) =>
  (await api.post('/api/drive', { action, ...options })).data;

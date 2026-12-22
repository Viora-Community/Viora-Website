import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalCommunity } from '../assets/x/community-local.js';

test('a community made while a refresh is running still shows to its owner', async () => {
  const kv = new Map(), list = [];
  let release, hold = false;
  const made = { id: 'c1', name: 'Club', role: 'owner', visibility: 'private', memberCount: 1, channels: [] };
  const remote = async (path, o) => {
    if (path === '/communities' && o?.method === 'POST') { list.push(made); return { community: made }; }
    if (path.startsWith('/bootstrap')) {
      const snapshot = { me: { id: 'u1' }, communities: [...list] };
      if (hold) { hold = false; await new Promise(r => { release = r; }); }
      return snapshot;
    }
    return { items: [] };
  };
  const local = createLocalCommunity({ account: 'a@b.test', remote, backend: { get: async k => kv.get(k), set: async (k, v) => kv.set(k, structuredClone(v)) } });
  await local.request('/bootstrap');
  local.refreshPeople(); hold = true;
  const old = local.request('/bootstrap');
  while (!release) await new Promise(r => setTimeout(r, 1));
  const create = local.request('/communities', { method: 'POST', body: { name: 'Club' } });
  await new Promise(r => setTimeout(r, 20)); release();
  assert.equal((await create).community.id, 'c1');
  await old;
  assert.deepEqual((await local.request('/bootstrap')).communities.map(c => c.id), ['c1']);
});

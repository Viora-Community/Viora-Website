import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalCommunity } from '../assets/x/community-local.js';

test('two chats with the same person become one, keeping every message', async () => {
  const kv = new Map(), backend = { get: async k => kv.get(k), set: async (k, v) => kv.set(k, structuredClone(v)) };
  const local = createLocalCommunity({ account: 'a@b.test', backend });
  const members = [{ id: 'me:a@b.test', name: 'Ann' }, { id: 'u2', name: 'Bo' }];
  const msg = (id, at) => ({ id, content: id, createdAt: at, author: { id: 'u2', name: 'Bo' }, reactions: {} });
  members[0].id = (await local.request('/bootstrap')).me.id;
  await local.request('/settings', { method: 'PATCH', body: {} }); // saves a first record, to find its key
  const key = [...kv.keys()].find(k => k.endsWith('|doc')), owner = key.slice(0, -4);
  kv.set(key, { communities: [], reminders: [], notifications: [], notificationSettings: {}, reads: {}, pendingReads: {}, muted: { 'dm:old': true },
    dms: [{ id: 'old', type: 'dm', name: 'Bo', members }, { id: 'u-u2', type: 'dm', name: 'Bo', members }], dmMap: { s1: 'old', s2: 'u-u2' } });
  kv.set(owner + '|msgs|dm:old', [msg('first', '2026-01-01T00:00:00Z'), msg('both', '2026-01-02T00:00:00Z')]);
  kv.set(owner + '|msgs|dm:u-u2', [msg('both', '2026-01-02T00:00:00Z'), msg('last', '2026-01-03T00:00:00Z')]);
  const { dms } = await local.request('/bootstrap');
  assert.deepEqual(dms.map(d => d.id), ['u-u2']);
  assert.equal(dms[0].muted, true);
  assert.deepEqual((await local.request('/dms/u-u2/messages')).messages.map(m => m.id), ['first', 'both', 'last']);
  assert.equal(kv.get(key).dmMap.s1, 'u-u2');
});

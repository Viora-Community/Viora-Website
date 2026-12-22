import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalCommunity } from '../assets/x/community-local.js';

test('a friend request found by the backup check refreshes the friend list without a live event', async () => {
  const kv = new Map();
  let incoming = [], items = [];
  const remote = async path => path === '/notifications' ? { items } : path.startsWith('/bootstrap') ? { me: { id: 'u1' }, friends: [], requests: { incoming, outgoing: [] } } : { items: [] };
  const local = createLocalCommunity({ account: 'a@b.test', remote, backend: { get: async k => kv.get(k), set: async (k, v) => kv.set(k, structuredClone(v)) } });
  const events = [];
  local.subscribe(name => events.push(name));
  await local.request('/bootstrap');
  incoming = [{ id: 'u2', name: 'Bo' }];
  items = [{ id: 'n1', type: 'friend_request', text: 'Bo sent you a friend request.', at: new Date().toISOString(), read: false }];
  await local.pullNotices();
  assert.ok(events.includes('friend'));
  assert.deepEqual((await local.request('/bootstrap')).requests.incoming.map(x => x.id), ['u2']);
});

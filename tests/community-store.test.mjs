import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommunityStore, mergeMessages, lostFriends, backfill } from '../assets/x/community-store.js';

const msg = (n, extra = {}) => ({ id: 'm' + n, createdAt: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString(), content: 'c' + n, ...extra });
const ids = list => list.map(m => m.id);
const memory = () => { const map = new Map(); return { get: async k => structuredClone(map.get(k)), set: async (k, v) => { map.set(k, structuredClone(v)); } }; };

test('messages survive a reload and stay private to their account', async () => {
  const backend = memory();
  await createCommunityStore({ account: 'A@x.com', backend }).savePage('channel:1', [msg(1), msg(2)]);
  assert.deepEqual(ids(await createCommunityStore({ account: 'a@x.com', backend }).messages('channel:1')), ['m1', 'm2']);
  assert.deepEqual(await createCommunityStore({ account: 'b@x.com', backend }).messages('channel:1'), []);
});

test('a deletion on the server removes the saved copy', () => {
  assert.deepEqual(ids(mergeMessages([msg(1), msg(2), msg(3)], [msg(1), msg(3)])), ['m1', 'm3']);
  assert.deepEqual(ids(mergeMessages([msg(1), msg(2), msg(3)], [msg(1), msg(2)])), ['m1', 'm2']);
});

test('older pages stay saved when the server sends only the newest', () => {
  assert.deepEqual(ids(mergeMessages([msg(1), msg(2), msg(3)], [msg(3), msg(4)], { hasMore: true })), ['m1', 'm2', 'm3', 'm4']);
});

test('history the server lost is kept and flagged, and unflagged when it returns', () => {
  const wiped = mergeMessages([msg(1), msg(2)], [msg(9)]);
  assert.deepEqual(wiped.map(m => !!m.savedOnly), [true, true, false]);
  assert.deepEqual(mergeMessages(wiped, [msg(9)]).length, 3);
  assert.ok(mergeMessages(wiped, [msg(1), msg(2), msg(9)]).every(m => !m.savedOnly));
});

test('a lost friend list is kept, a single removal is not', () => {
  const friends = [{ id: 'a' }, { id: 'b' }];
  assert.equal(lostFriends(friends, []).length, 2);
  assert.equal(lostFriends(friends, [{ id: 'a' }]).length, 0);
  assert.equal(lostFriends(friends, [], ['a']).length, 1);
});

test('backfill saves the full history', async () => {
  const store = createCommunityStore({ account: 'a', backend: memory() });
  const all = [1, 2, 3, 4, 5].map(n => msg(n));
  await backfill(store, 'dm:1', async before => {
    const list = before ? all.slice(0, all.findIndex(m => m.id === before)) : all;
    return { messages: list.slice(-2), hasMore: list.length > 2 };
  }, 0);
  assert.deepEqual(ids(await store.messages('dm:1')), ['m1', 'm2', 'm3', 'm4', 'm5']);
});

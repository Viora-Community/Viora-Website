import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalCommunity } from '../assets/x/community-local.js';

const memory = () => { const map = new Map(); return { map, get: async k => structuredClone(map.get(k)), set: async (k, v) => { map.set(k, structuredClone(v)); } }; };
const make = (backend, extra = {}) => createLocalCommunity({ account: 'Ada@x.com', name: 'Ada', backend, fileUrl: () => 'blob:file', ...extra });

async function community(local) {
  const { community: c } = await local.request('/communities', { method: 'POST', body: { name: 'Lab', channels: [{ name: 'Bugs' }] } });
  return { c, ch: c.channels[0] };
}

test('communities, messages and files survive a reload', async () => {
  const backend = memory(), local = make(backend);
  const { ch } = await community(local);
  const { attachment } = await local.request('/media', { method: 'POST', body: { name: 'a.txt', contentType: 'text/plain', data: btoa('hi') } });
  const { message } = await local.request(`/channels/${ch.id}/messages`, { method: 'POST', body: { content: 'hello', attachments: [attachment] } });
  await local.request(`/messages/${message.id}/reactions`, { method: 'POST', body: { scopeType: 'channel', scopeId: ch.id, emoji: '👍' } });
  const again = make(backend);
  const boot = await again.request('/bootstrap');
  assert.equal(boot.communities[0].name, 'Lab');
  const page = await again.request(`/channels/${ch.id}/messages`);
  assert.equal(page.messages[0].content, 'hello');
  assert.deepEqual(page.messages[0].reactions['👍'], [again.me.id]);
  assert.equal(page.messages[0].attachments[0].url, 'blob:file');
  assert.equal((await again.request('/search?q=hell')).results.length, 1);
  await again.request(`/messages/${message.id}`, { method: 'DELETE', body: { scopeType: 'channel', scopeId: ch.id } });
  assert.equal((await again.request(`/channels/${ch.id}/messages`)).messages.length, 0);
});

test('@Viora answers, reminds and builds checklists', async () => {
  let at = Date.parse('2026-12-13T12:00:00Z');
  const local = make(memory(), { now: () => at, ask: async prompt => prompt.startsWith('Return ONLY') ? '["one","two"]' : 'Sure.' });
  const events = [];
  local.subscribe((name, data) => events.push([name, data]));
  const { ch } = await community(local);
  for (const content of ['@Viora hi', '@Viora make a checklist for launch', '@Viora remind me in 5 minutes to stretch']) {
    await local.request(`/channels/${ch.id}/messages`, { method: 'POST', body: { content } });
    await local.drainAI();
  }
  const { messages } = await local.request(`/channels/${ch.id}/messages`);
  assert.ok(messages.some(m => m.ai && m.content === 'Sure.'));
  assert.deepEqual(messages.find(m => m.tasks).tasks.map(t => t.text), ['one', 'two']);
  at += 6 * 60e3;
  assert.equal(await local.tick(), 1);
  assert.equal(await local.tick(), 0);
  assert.ok(events.some(([name, d]) => name === 'notification' && d.notification.text === 'Reminder: stretch'));
});

test('the one-time copy only reads the server, and does not run twice', async () => {
  const backend = memory(), local = make(backend), reads = [];
  const get = async path => {
    reads.push(path);
    if (path === '/bootstrap') return { me: { id: 'srv' }, dms: [], communities: [{ id: 'c1', name: 'Old', iconUrl: 'https://x/i', channels: [{ id: 'h1', name: 'general', type: 'text' }] }] };
    return { hasMore: false, messages: [{ id: 'm1', author: { id: 'srv', name: 'Ada' }, content: 'from before', createdAt: '2026-01-01T00:00:00Z', reactions: {}, attachments: [] }] };
  };
  const download = async () => new Blob(['x']);
  assert.equal(await local.importOnce({ get, download }), true);
  const { messages } = await local.request('/channels/h1/messages');
  assert.equal(messages[0].author.id, local.me.id);
  const count = reads.length;
  assert.equal(await local.importOnce({ get, download }), false);
  assert.equal(reads.length, count);
});

test('a failed copy is tried again, and sharing actions explain themselves', async () => {
  const local = make(memory());
  assert.equal(await local.importOnce({ get: async () => { throw new Error('down'); }, download: async () => null }), false);
  await assert.rejects(local.request('/friends/requests', { method: 'POST', body: { userId: 'x' } }), /only in this browser/);
  await assert.rejects(local.request('/invites/join', { method: 'POST', body: { code: 'x' } }), /only in this browser/);
});

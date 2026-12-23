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

/* A small stand-in for the server: who is friends with whom, and the mailbox. */
function server() {
  const inbox = { a: [], b: [] }, sent = [], state = { down: false };
  const person = id => ({ id, name: id === 'a' ? 'Ada' : 'Ben', avatar: '' });
  let n = 0;
  const as = uid => async (path, options = {}) => {
    if (state.down) throw Object.assign(new Error('down'), { status: 503 });
    const other = uid === 'a' ? 'b' : 'a';
    if (path.startsWith('/bootstrap')) return { me: person(uid), friends: [person(other)], communities: [] };
    if (path === '/relay' && options.method === 'POST') {
      const { to, ...item } = options.body;
      sent.push(options.body);
      inbox[to].push({ ...structuredClone(item), id: 'i' + ++n, at: new Date().toISOString(), from: person(uid) });
      return { ok: true };
    }
    if (path === '/relay') return { items: structuredClone(inbox[uid]), more: false };
    if (path === '/relay/ack') { inbox[uid] = inbox[uid].filter(x => !options.body.ids.includes(x.id)); return { ok: true }; }
    throw new Error('unexpected ' + path);
  };
  return { as, inbox, sent, state };
}

test('a message waits on the server until the other browser has saved it', async () => {
  const hub = server(), phone = memory();
  const ada = make(memory(), { remote: hub.as('a') }), ben = make(phone, { account: 'ben@x.com', name: 'Ben', remote: hub.as('b') });
  await ada.request('/bootstrap');
  const { conversation } = await ada.request('/dms', { method: 'POST', body: { userId: 'b' } });
  const { attachment } = await ada.request('/media', { method: 'POST', body: { name: 'a.txt', contentType: 'text/plain', data: btoa('hi') } });
  hub.state.down = true;
  const { message } = await ada.request(`/dms/${conversation.id}/messages`, { method: 'POST', body: { content: 'hello', attachments: [attachment] } });
  await ada.flush();
  assert.equal(hub.inbox.b.length, 0, 'kept in the outbox while the server is unreachable');
  hub.state.down = false;
  await ada.flush();
  assert.equal(hub.inbox.b.length, 1);
  assert.equal(atob(hub.sent[0].message.attachments[0].data), 'hi');

  await ben.pull();
  assert.equal(hub.inbox.b.length, 0, 'removed once saved');
  const later = make(phone, { account: 'ben@x.com', name: 'Ben' });
  const [dm] = (await later.request('/bootstrap')).dms;
  const [got] = (await later.request(`/dms/${dm.id}/messages`)).messages;
  assert.deepEqual([got.id, got.content, got.author.name, got.attachments[0].name], [message.id, 'hello', 'Ada', 'a.txt']);

  await ada.request(`/messages/${message.id}`, { method: 'PATCH', body: { scopeType: 'dm', scopeId: conversation.id, content: 'hello there' } });
  await ada.flush(); await ben.pull();
  assert.equal((await later.request(`/dms/${dm.id}/messages`)).messages[0].content, 'hello there');
  await ada.request(`/messages/${message.id}`, { method: 'DELETE', body: { scopeType: 'dm', scopeId: conversation.id } });
  await ada.flush(); await ben.pull();
  assert.equal((await later.request(`/dms/${dm.id}/messages`)).messages.length, 0);
});

test('a file too big to send stays with its sender, and the other person is told', async () => {
  const hub = server(), ada = make(memory(), { remote: hub.as('a') }), ben = make(memory(), { remote: hub.as('b'), account: 'ben@example.com', name: 'Ben' });
  await ada.request('/bootstrap'); await ben.request('/bootstrap');
  const { conversation } = await ada.request('/dms', { method: 'POST', body: { userId: 'b' } });
  const file = new Blob([new Uint8Array(16 * 1024 * 1024)], { type: 'application/zip' });
  const { attachment } = await ada.request('/media', { method: 'POST', body: { name: 'big.zip', contentType: 'application/zip', file, scope: { type: 'dm', id: conversation.id } } });
  assert.equal(attachment.size, file.size);
  await ada.request(`/dms/${conversation.id}/messages`, { method: 'POST', body: { content: '', attachments: [attachment] } });
  await ada.flush(); await ben.pull();
  const { dms } = await ben.request('/bootstrap');
  const got = (await ben.request(`/dms/${dms[0].id}/messages`)).messages[0];
  assert.match(got.content, /big\.zip \(16 MB\) is saved only in the sender's browser/);
  assert.equal(got.attachments.length, 0);
  assert.equal((await ada.request(`/dms/${conversation.id}/messages`)).messages[0].attachments[0].name, 'big.zip');
});

test('uploads stop at 400 MB', async () => {
  const ada = make(memory());
  const file = { size: 400 * 1024 * 1024 + 1, slice() { return this; } };
  await assert.rejects(ada.request('/media', { method: 'POST', body: { name: 'a.zip', contentType: 'application/zip', file, scope: { type: 'channel', id: 'x' } } }), /400 MB/);
});

test('friend requests from the server reach the bell once', async () => {
  const items = [{ id: 'f1', type: 'friend_request', text: 'Bo sent you a friend request.', at: '2026-12-14T10:00:00Z', read: false, link: { type: 'friends' } },
    { id: 'old', type: 'message', text: 'legacy', at: '2026-01-01T00:00:00Z', read: false }];
  const local = make(memory(), { remote: async path => path === '/notifications' ? { items } : {} });
  const events = [];
  local.subscribe((name, data) => { if (name === 'notification') events.push(data.notification.id); });
  await local.pullNotices();
  await local.pullNotices();
  assert.deepEqual(events, ['f1']);
  assert.equal((await local.request('/notifications')).unread, 1);
});

test('pictures from the server are kept in this browser', async () => {
  const store = memory(), url = 'https://api.test/api/community/media/icon/abc.png?t=1';
  const remote = async path => path.startsWith('/bootstrap')
    ? { me: { id: 'a' }, communities: [{ id: 'c1', name: 'Club', role: 'member', memberCount: 2, iconUrl: url, channels: [] }], dms: [], friends: [], requests: { incoming: [], outgoing: [] }, blocked: [], discover: [] }
    : { items: [] };
  let downloads = 0;
  const fetchFile = async () => { downloads++; return new Blob(['x'], { type: 'image/png' }); };
  const first = make(store, { remote, fetchFile });
  assert.equal((await first.request('/bootstrap')).communities[0].iconUrl, url);
  await new Promise(resolve => setTimeout(resolve, 20));
  const later = make(store, { remote, fetchFile });
  assert.match((await later.request('/bootstrap')).communities[0].iconUrl, /^blob:/);
  assert.equal(downloads, 1);
});

test('a muted channel keeps its unread count hidden until unmuted', async () => {
  const local = make(memory()), { ch } = await community(local);
  const mute = on => local.request(`/channels/${ch.id}/mute`, { method: 'POST', body: { on } });
  const channel = async () => (await local.request('/bootstrap')).communities[0].channels.find(x => x.id === ch.id);
  await mute(true);
  assert.deepEqual([(await channel()).muted, (await channel()).unread], [true, 0]);
  await mute(false);
  assert.equal((await channel()).muted, false);
});

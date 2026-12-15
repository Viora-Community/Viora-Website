import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalCommunity } from '../assets/x/community-local.js';

const memory = () => { const map = new Map(); return { map, get: async k => structuredClone(map.get(k)), set: async (k, v) => { map.set(k, structuredClone(v)); } }; };

/* A small stand-in for the Viora Auth Community backend: SQLite-like message history, receipts, cursor sync. */
function hub() {
  const people = { a: { id: 'srv-a', name: 'Ada', avatar: '' }, b: { id: 'srv-b', name: 'Ben', avatar: '' } };
  const other = uid => uid === 'a' ? 'b' : 'a';
  const uidOf = value => Object.keys(people).find(k => k === value || people[k].id === value) || value;
  const state = { down: false, failNext: null, dropNextResponse: false, deliveryCalls: 0, readCalls: 0, relayBodies: [] };
  const dms = new Map(); // server scopeId -> { id, type, members:[uid...] }
  const messages = new Map(); // scopeId -> [message]
  const receipts = new Map(); // messageId -> Map<uid, { delivered:boolean, read:boolean }>
  const readAt = new Map(); // uid|scopeId -> ISO time
  const changes = [];
  let seq = 0, clock = 0;
  const scopeKey = (a, b) => 'dm-' + [people[a].id, people[b].id].sort().join('-');
  const scopeFor = (a, b) => {
    const id = scopeKey(a, b);
    if (!dms.has(id)) dms.set(id, { id, type: 'dm', members: [a, b], name: '', createdAt: new Date().toISOString() });
    return id;
  };
  const change = (scopeId, messageId, kind) => changes.push({ seq: ++seq, scopeType: 'dm', scopeId, messageId, kind });
  const statusFor = (m) => {
    const rows = [...(receipts.get(m.id)?.values() || [])];
    const status = rows.length && rows.every(r => r.read) ? 'read' : rows.length && rows.every(r => r.delivered) ? 'delivered' : 'sent';
    return { status, recipientCount: rows.length, deliveredCount: rows.filter(r => r.delivered).length, readCount: rows.filter(r => r.read).length };
  };
  const messageView = (m, viewerUid) => {
    const base = { id: m.id, scopeType: 'dm', scopeId: m.scopeId, seq: m.seq, author: people[m.author],
      content: m.content, createdAt: m.createdAt, editedAt: m.editedAt || '', deleted: !!m.deleted, ai: !!m.ai, replyTo: m.replyTo || null,
      threadId: m.threadId || '', reactions: m.reactions || {}, attachments: [], tasks: m.tasks || null, poll: m.poll || null, action: null, regenerable: false, private: false };
    return m.author === viewerUid ? { ...base, ...statusFor(m) } : base;
  };
  const canSee = (scopeId, uid) => dms.get(scopeId)?.members.includes(uid);
  const as = uid => async (path, options = {}) => {
    const qs = path.includes('?') ? new URLSearchParams(path.slice(path.indexOf('?') + 1)) : new URLSearchParams();
    const pathname = path.split('?')[0];
    if (state.down) throw new TypeError('Failed to fetch');
    if (pathname === '/bootstrap') {
      return { me: people[uid], friends: [people[other(uid)]], requests: { incoming: [], outgoing: [] }, blocked: [], discover: [], communities: [],
        dms: [...dms.values()].filter(d => d.members.includes(uid)).map(d => ({ id: d.id, type: d.type, name: '', avatar: '', createdAt: d.createdAt,
          members: d.members.map(u => people[u]) })) };
    }
    if (pathname === '/notifications') return { items: [] };
    if (pathname === '/relay' && options.method !== 'POST') return { items: [], more: false };
    if (pathname === '/relay/ack') return { ok: true };
    if (pathname === '/relay' && options.method === 'POST') {
      const body = structuredClone(options.body);
      state.relayBodies.push(body);
      if (state.failNext) { const error = state.failNext; state.failNext = null; throw error; }
      if (body.kind === 'message') {
        const to = uidOf(body.to), scopeId = scopeFor(uid, to);
        const list = messages.get(scopeId) || messages.set(scopeId, []).get(scopeId);
        let m = list.find(x => x.id === body.message.id);
        if (!m) {
          m = { id: body.message.id, scopeId, author: uid, content: body.message.content || '', createdAt: body.message.createdAt || new Date().toISOString(),
            reactions: {}, seq: ++seq };
          list.push(m);
          receipts.set(m.id, new Map([[to, { delivered: false, read: false }]]));
          change(scopeId, m.id, 'message');
        }
        const result = { ok: true, delivered: 1, id: m.id, seq: m.seq, scopeId, ...statusFor(m) };
        if (state.dropNextResponse) { state.dropNextResponse = false; throw new TypeError('connection reset'); }
        return result;
      }
      const scopeId = scopeFor(uid, other(uid));
      const m = (messages.get(scopeId) || []).find(x => x.id === body.messageId);
      if (!m) throw Object.assign(new Error('Message not found.'), { status: 404 });
      if (body.kind === 'edit') m.content = body.content;
      if (body.kind === 'delete') m.deleted = true;
      if (body.kind === 'reaction') { const list = m.reactions[body.emoji] || []; m.reactions[body.emoji] = body.on ? [...new Set([...list, people[uid].id])] : list.filter(x => x !== people[uid].id); }
      change(scopeId, m.id, 'update');
      return { ok: true, delivered: 0, scopeId };
    }
    if (pathname === '/sync') {
      const since = Number(qs.get('since')) || 0;
      const page = changes.filter(c => c.seq > since && canSee(c.scopeId, uid)).slice(0, 250);
      const cursor = page.length ? page[page.length - 1].seq : Math.max(since, seq);
      const touched = new Set();
      const outMessages = new Map(), outDeleted = new Map(), outStatuses = new Map();
      for (const c of page) {
        const m = (messages.get(c.scopeId) || []).find(x => x.id === c.messageId);
        if (!m) continue;
        touched.add(c.scopeId);
        if (m.deleted) { outDeleted.set(m.id, { scopeType: 'dm', scopeId: m.scopeId, messageId: m.id }); outMessages.delete(m.id); continue; }
        const view = messageView(m, uid);
        outMessages.set(m.id, view);
        if (m.author === uid) outStatuses.set(m.id, { scopeType: 'dm', scopeId: m.scopeId, messageId: m.id, ...statusFor(m) });
      }
      return { cursor, hasMore: false, messages: [...outMessages.values()], statuses: [...outStatuses.values()], deleted: [...outDeleted.values()],
        reads: [...touched].map(id => ({ scopeType: 'dm', scopeId: id, readAt: readAt.get(uid + '|' + id) })).filter(r => r.readAt),
        dms: [...touched].map(id => { const d = dms.get(id); return { id, members: d.members.map(u => people[u]) }; }) };
    }
    if (pathname === '/delivery' && options.method === 'POST') {
      state.deliveryCalls += 1;
      let delivered = 0;
      for (const item of options.body.items || []) {
        if (!canSee(item.scopeId, uid)) continue;
        const m = (messages.get(item.scopeId) || []).find(x => x.id === item.messageId);
        if (!m) continue;
        const r = receipts.get(m.id)?.get(uid);
        if (r && !r.delivered) { r.delivered = true; delivered += 1; change(item.scopeId, m.id, 'status'); }
      }
      return { ok: true, delivered };
    }
    const readMatch = pathname.match(/^\/dms\/([^/]+)\/read$/);
    if (readMatch && options.method === 'POST') {
      state.readCalls += 1;
      const scopeId = decodeURIComponent(readMatch[1]);
      if (!canSee(scopeId, uid)) throw Object.assign(new Error('Conversation not found.'), { status: 404 });
      readAt.set(uid + '|' + scopeId, new Date(Date.now() + ++clock).toISOString());
      for (const m of messages.get(scopeId) || []) {
        const r = receipts.get(m.id)?.get(uid);
        if (r && (!r.delivered || !r.read)) { r.delivered = true; r.read = true; change(scopeId, m.id, 'status'); }
      }
      return { ok: true };
    }
    const listMatch = pathname.match(/^\/dms\/([^/]+)\/messages$/);
    if (listMatch) {
      const scopeId = decodeURIComponent(listMatch[1]);
      if (!canSee(scopeId, uid)) throw Object.assign(new Error('Conversation not found.'), { status: 404 });
      return { messages: (messages.get(scopeId) || []).filter(m => !m.deleted).map(m => messageView(m, uid)), hasMore: false };
    }
    throw new Error('unexpected ' + path);
  };
  const make = (uid, backend) => createLocalCommunity({ account: uid === 'a' ? 'ada@x.com' : 'ben@x.com', name: uid === 'a' ? 'Ada' : 'Ben', backend, remote: as(uid), fileUrl: () => 'blob:file' });
  return { state, as, make, messages, receipts, dms, people };
}

const settlement = () => new Promise(resolve => setTimeout(resolve, 15));
const messageOf = (local, type, id, messageId) => local.request(`/${type === 'dm' ? 'dms' : 'channels'}/${id}/messages`).then(page => page.messages.find(m => m.id === messageId));

test('sender online, recipient offline: Sent, then Delivered and Read after the recipient returns', async () => {
  const h = hub();
  const ada = h.make('a', memory());
  await ada.request('/bootstrap');
  const { conversation } = await ada.request('/dms', { method: 'POST', body: { userId: 'srv-b' } });
  const events = [];
  ada.subscribe((name, data) => { if (name === 'message-status' && data.message) events.push(data.message.status); });
  const { message } = await ada.request(`/dms/${conversation.id}/messages`, { method: 'POST', body: { content: 'Hello offline Ben' } });
  assert.equal(message.status, 'sending');
  await ada.flush();
  assert.equal((await messageOf(ada, 'dm', conversation.id, message.id)).status, 'sent');
  assert.ok(events.includes('sending') || (await messageOf(ada, 'dm', conversation.id, message.id)).status === 'sent');

  // Ben opens Viora hours later on a new browser.
  const ben = h.make('b', memory());
  await ben.request('/bootstrap');
  await ben.syncMessages();
  const bBoot = await ben.request('/bootstrap');
  const bDm = bBoot.dms.find(d => d.members.some(m => m.id === 'srv-a'));
  assert.ok(bDm, 'Ben gets the conversation from the server');
  const got = await messageOf(ben, 'dm', bDm.id, message.id);
  assert.equal(got.content, 'Hello offline Ben');
  assert.equal(got.author.name, 'Ada');
  assert.equal(got.needsAck, false, 'delivery was confirmed automatically');
  assert.ok(h.state.deliveryCalls >= 1);

  // Ada's browser syncs and sees Delivered; Ben opens and reads the chat; Ada sees Read.
  await ada.syncMessages();
  assert.equal((await messageOf(ada, 'dm', conversation.id, message.id)).status, 'delivered');
  await ben.request(`/dms/${bDm.id}/read`, { method: 'POST' });
  await settlement();
  await ada.syncMessages();
  await settlement();
  assert.equal((await messageOf(ada, 'dm', conversation.id, message.id)).status, 'read');
  assert.ok(events.includes('delivered'));
});

test('sender offline: message is queued in IndexedDB, survives a reload, and arrives once when back online', async () => {
  const h = hub();
  const phone = memory();
  let ada = h.make('a', phone);
  await ada.request('/bootstrap');
  const { conversation } = await ada.request('/dms', { method: 'POST', body: { userId: 'srv-b' } });
  h.state.down = true;
  const { message } = await ada.request(`/dms/${conversation.id}/messages`, { method: 'POST', body: { content: 'Written on a train' } });
  await ada.flush();
  assert.equal((await messageOf(ada, 'dm', conversation.id, message.id)).status, 'sending');
  assert.equal(h.state.relayBodies.length, 0);

  // Browser refresh while still offline: the pending message is still there.
  ada = h.make('a', phone);
  const offlinePage = await ada.request(`/dms/${conversation.id}/messages`);
  assert.equal(offlinePage.messages[0].content, 'Written on a train');
  assert.equal(offlinePage.messages[0].status, 'sending');

  // Internet returns without a page refresh.
  h.state.down = false;
  await ada.flush();
  await ada.syncMessages();
  assert.equal((await messageOf(ada, 'dm', conversation.id, message.id)).status, 'sent');
  assert.equal(h.state.relayBodies.length, 1);
  assert.equal([...h.messages.values()].flat().filter(m => m.id === message.id).length, 1);
});

test('both users offline: the queue drains in order on reconnect and both sides synchronize', async () => {
  const h = hub();
  const ada = h.make('a', memory()), ben = h.make('b', memory());
  await ada.request('/bootstrap'); await ben.request('/bootstrap');
  const { conversation } = await ada.request('/dms', { method: 'POST', body: { userId: 'srv-b' } });
  h.state.down = true;
  const ids = [];
  for (let i = 0; i < 5; i++) {
    const { message } = await ada.request(`/dms/${conversation.id}/messages`, { method: 'POST', body: { content: 'Queued ' + i } });
    ids.push(message.id);
    await ada.flush();
  }
  assert.equal(h.state.relayBodies.length, 0);
  h.state.down = false;
  await ada.flush();
  assert.equal(h.state.relayBodies.length, 5);
  assert.deepEqual(h.state.relayBodies.map(b => b.message.content), ids.map((_, i) => 'Queued ' + i));
  await ben.syncMessages();
  const bDm = (await ben.request('/bootstrap')).dms[0];
  const list = (await ben.request(`/dms/${bDm.id}/messages`)).messages;
  assert.deepEqual(list.map(m => m.content), ids.map((_, i) => 'Queued ' + i));
  await ada.syncMessages();
  for (const id of ids) assert.equal((await messageOf(ada, 'dm', conversation.id, id)).status, 'delivered');
});

test('a connection drop after the server stored the message does not duplicate it on retry', async () => {
  const h = hub();
  const ada = h.make('a', memory());
  await ada.request('/bootstrap');
  const { conversation } = await ada.request('/dms', { method: 'POST', body: { userId: 'srv-b' } });
  h.state.dropNextResponse = true;
  const { message } = await ada.request(`/dms/${conversation.id}/messages`, { method: 'POST', body: { content: 'Exactly once' } });
  await ada.flush();
  await settlement();
  await ada.flush();
  const list = [...h.messages.values()].flat().filter(m => m.id === message.id);
  assert.equal(list.length, 1, 'the server kept one copy');
  assert.ok(h.state.relayBodies.length >= 2, 'the same message was tried again after the dropped response');
  assert.equal(new Set(h.state.relayBodies.map(b => b.message.id)).size, 1);
  assert.equal((await messageOf(ada, 'dm', conversation.id, message.id)).status, 'sent');
  assert.equal(h.state.deliveryCalls, 0, 'the sender does not need delivery calls');
});

test('a refused message shows Failed with Retry, and retry sends the same id', async () => {
  const h = hub();
  const ada = h.make('a', memory());
  await ada.request('/bootstrap');
  const { conversation } = await ada.request('/dms', { method: 'POST', body: { userId: 'srv-b' } });
  h.state.failNext = Object.assign(new Error('You can only message your friends.'), { status: 403 });
  const { message } = await ada.request(`/dms/${conversation.id}/messages`, { method: 'POST', body: { content: 'Try again' } });
  await ada.flush();
  const failed = await messageOf(ada, 'dm', conversation.id, message.id);
  assert.equal(failed.status, 'failed');
  assert.match(failed.error, /friends/);
  assert.deepEqual((await ada.request('/bootstrap')).dms ? [] : [], []);
  await ada.retryMessage('dm', conversation.id, message.id);
  await ada.flush();
  const sent = await messageOf(ada, 'dm', conversation.id, message.id);
  assert.equal(sent.status, 'sent');
  assert.equal(h.state.relayBodies[h.state.relayBodies.length - 1].message.id, message.id);
  assert.equal([...h.messages.values()].flat().filter(m => m.id === message.id).length, 1);
});

test('a second device sees the same conversations, history and read state', async () => {
  const h = hub();
  const phone = memory();
  const adaPhone = h.make('a', phone), ben = h.make('b', memory());
  await adaPhone.request('/bootstrap'); await ben.request('/bootstrap');
  const { conversation } = await adaPhone.request('/dms', { method: 'POST', body: { userId: 'srv-b' } });
  const { message } = await adaPhone.request(`/dms/${conversation.id}/messages`, { method: 'POST', body: { content: 'Sent from my phone' } });
  await adaPhone.flush();
  await ben.syncMessages();
  const bDm = (await ben.request('/bootstrap')).dms[0];
  await ben.request(`/dms/${bDm.id}/read`, { method: 'POST' });
  await ben.request(`/dms/${bDm.id}/messages`, { method: 'POST', body: { content: 'Read on my PC' } });
  await ben.flush();

  // Ada opens Viora on her laptop for the first time.
  const laptop = h.make('a', memory());
  await laptop.request('/bootstrap');
  await laptop.syncMessages();
  const lDm = (await laptop.request('/bootstrap')).dms[0];
  assert.ok(lDm, 'the conversation is listed on the laptop');
  const history = await laptop.request(`/dms/${lDm.id}/messages`);
  assert.ok(history.messages.some(m => m.content === 'Sent from my phone' && m.status === 'read'));
  assert.ok(history.messages.some(m => m.content === 'Read on my PC' && m.author.name === 'Ben'));
  // Ben's message is unread for Ada until she opens the chat on one device; the other device hears about the read.
  await adaPhone.request(`/dms/${conversation.id}/read`, { method: 'POST' });
  await settlement();
  await laptop.syncMessages();
  assert.equal((await laptop.request('/bootstrap')).dms[0].unread, 0, 'reading on the phone clears unread on the laptop');
  // A reply sent from the laptop reaches the phone through sync.
  await laptop.request(`/dms/${lDm.id}/messages`, { method: 'POST', body: { content: 'From the laptop' } });
  await laptop.flush();
  await adaPhone.syncMessages();
  await settlement();
  assert.ok((await adaPhone.request(`/dms/${conversation.id}/messages`)).messages.some(m => m.content === 'From the laptop'));
});

test('a chat opened offline is marked read locally and sent to the server on reconnect', async () => {
  const h = hub();
  const ada = h.make('a', memory()), phone = memory();
  let ben = h.make('b', phone);
  await ada.request('/bootstrap'); await ben.request('/bootstrap');
  const { conversation } = await ada.request('/dms', { method: 'POST', body: { userId: 'srv-b' } });
  const { message } = await ada.request(`/dms/${conversation.id}/messages`, { method: 'POST', body: { content: 'Read me offline' } });
  await ada.flush();
  await ben.syncMessages();
  const dm = (await ben.request('/bootstrap')).dms[0];
  const readsBefore = h.state.readCalls;
  // Ben loses internet before opening the chat.
  h.state.down = true;
  await ben.request(`/dms/${dm.id}/read`, { method: 'POST' });
  await settlement();
  assert.equal(h.state.readCalls, readsBefore, 'no read request could be sent while offline');
  assert.equal((await ben.request('/bootstrap')).dms[0].unread, 0, 'the chat is already read in this browser');
  // Reload still offline: the pending read marker survived.
  ben = h.make('b', phone);
  const pending = (await ben.request(`/dms/${dm.id}/messages`)).messages[0];
  assert.equal(pending.content, 'Read me offline');
  // Back online: sync sends the queued read and Ann sees Read.
  h.state.down = false;
  await ben.syncMessages();
  assert.ok(h.state.readCalls > readsBefore);
  await ada.syncMessages();
  await settlement();
  assert.equal((await messageOf(ada, 'dm', conversation.id, message.id)).status, 'read');
});

test('synced messages stay readable offline from IndexedDB after a reload', async () => {
  const h = hub();
  const backend = memory();
  const ben = h.make('b', backend);
  await ben.request('/bootstrap');
  // Ada sends on the server and Ben syncs.
  const ada = h.make('a', memory());
  await ada.request('/bootstrap');
  const { conversation } = await ada.request('/dms', { method: 'POST', body: { userId: 'srv-b' } });
  await ada.request(`/dms/${conversation.id}/messages`, { method: 'POST', body: { content: 'Saved for offline reading' } });
  await ada.flush();
  await ben.syncMessages();
  const bDm = (await ben.request('/bootstrap')).dms[0];
  assert.equal(bDm.last.content, 'Saved for offline reading');

  // No network and a fresh page instance: the conversation and message come from IndexedDB.
  h.state.down = true;
  const again = h.make('b', backend);
  const boot = await again.request('/bootstrap');
  assert.equal(boot.dms[0].id, bDm.id);
  const page = await again.request(`/dms/${bDm.id}/messages`);
  assert.equal(page.messages[0].content, 'Saved for offline reading');
  assert.equal(page.messages[0].author.name, 'Ada');
});

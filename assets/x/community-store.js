/* Viora Community — the copy of your messages and friends kept in this browser (IndexedDB).
   It survives site updates: the service worker only clears its own file caches, never this database.
   The server stays in charge. This copy is shown while loading, when the server cannot be reached, and when
   the server comes back with none of the history this browser already had. Entries it no longer has are
   flagged savedOnly. Never rename the database or drop its store in a later version. */
export const DB_NAME = 'viora_community';
const STORE = 'kv';
const KEEP = 5000; // newest messages kept per chat

const at = m => Date.parse(m?.createdAt) || 0;
const byTime = (a, b) => at(a) - at(b);
const flag = m => ({ ...m, savedOnly: true });

/* One server page merged into the saved history.
   Inside the range the page covers, a missing message was deleted and is dropped. */
export function mergeMessages(saved, page, { hasMore = false, before = '' } = {}) {
  const ids = new Set(page.map(m => m.id));
  const live = saved.filter(m => !m.savedOnly);
  // The server returned a "complete" history sharing nothing with ours: treat it as lost, not as deleted.
  const lost = !before && !hasMore && live.length >= 2 && live.every(m => !ids.has(m.id));
  const times = page.map(at);
  const oldest = times.length ? Math.min(...times) : Infinity;
  const newest = times.length ? Math.max(...times) : -Infinity;
  const covered = m => {
    if (before) return page.length > 0 && at(m) <= newest && (!hasMore || at(m) >= oldest);
    return !hasMore || at(m) >= oldest;
  };
  const kept = saved.filter(m => !ids.has(m.id)).flatMap(m => m.savedOnly ? [m] : lost ? [flag(m)] : covered(m) ? [] : [m]);
  return [...kept, ...page].sort(byTime);
}

/* Friends the server no longer lists, only when it has lost the whole list. Removing one friend removes it here. */
export function lostFriends(saved, server, blocked = []) {
  const ids = new Set(server.map(f => f.id));
  const live = saved.filter(f => !f.savedOnly);
  const lost = live.length >= 2 && live.every(f => !ids.has(f.id));
  return saved.filter(f => !ids.has(f.id) && !blocked.includes(f.id) && (f.savedOnly || lost)).map(flag);
}

export function indexedBackend() {
  let opening = null;
  const open = () => opening || (opening = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => { const db = request.result; db.onversionchange = () => { db.close(); opening = null; }; resolve(db); };
    request.onerror = () => reject(request.error);
  }).catch(error => { opening = null; throw error; }));
  const run = async (mode, work) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  };
  return { get: key => run('readonly', s => s.get(key)), set: (key, value) => run('readwrite', s => s.put(value, key)) };
}

/* Every call is best effort: private windows or a full disk must never break the chat. */
export function createCommunityStore({ account, backend = indexedBackend() }) {
  const owner = String(account || '').trim().toLowerCase();
  let queue = Promise.resolve();
  const serial = work => { const next = queue.then(work).catch(() => null); queue = next; return next; };
  const get = async key => owner ? (await backend.get(owner + '|' + key)) ?? null : null;
  const set = async (key, value) => { if (owner) await backend.set(owner + '|' + key, value); };
  const chat = async scope => (await get('chat|' + scope)) || { messages: [], complete: false };
  const write = (scope, record) => set('chat|' + scope, { ...record, messages: record.messages.slice(-KEEP) });

  return {
    snapshot: () => serial(() => get('snapshot')),
    saveSnapshot: data => serial(() => set('snapshot', data)),
    messages: async scope => (await serial(() => chat(scope)))?.messages || [],
    /* Merges a server page and returns the whole saved history, or null when nothing could be saved. */
    savePage: (scope, page, options = {}) => serial(async () => {
      const record = await chat(scope);
      const known = new Set(record.messages.map(m => m.id));
      const messages = mergeMessages(record.messages, page, options);
      const complete = record.complete || !options.hasMore;
      await write(scope, { messages, complete });
      return { messages, wasComplete: record.complete, overlapped: page.some(m => known.has(m.id)) };
    }),
    /* Adds or updates single messages (sent, edited, live). Deleted ones are removed. */
    upsert: (scope, list) => serial(async () => {
      if (!list.length) return;
      const record = await chat(scope);
      const map = new Map(record.messages.map(m => [m.id, m]));
      for (const m of list) if (m.deleted) map.delete(m.id); else map.set(m.id, m);
      await write(scope, { ...record, messages: [...map.values()].sort(byTime) });
    }),
    remove: (scope, id) => serial(async () => {
      const record = await chat(scope);
      await write(scope, { ...record, messages: record.messages.filter(m => m.id !== id) });
    })
  };
}

/* Saves a chat's full history, newest page first, and stops once it reaches what is already saved. */
export async function backfill(store, scope, fetchPage, wait = 250) {
  let before = '';
  for (let i = 0; i < 100; i++) {
    const data = await fetchPage(before);
    const page = Array.isArray(data.messages) ? data.messages : [];
    const saved = await store.savePage(scope, page, { hasMore: !!data.hasMore, before });
    if (!saved || !data.hasMore || !page.length || (saved.wasComplete && saved.overlapped) || page[0].id === before) return;
    before = page[0].id;
    await new Promise(resolve => setTimeout(resolve, wait));
  }
}

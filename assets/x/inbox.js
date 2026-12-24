/* Notifications and messages inside app.html.
   A bell in the header opens a side panel: what happened, your conversations, and a private thread with Viora.
   Messages and notifications come from the Community data saved in this browser (community-local.js);
   the private Viora thread uses /api/chat and is kept in this browser only. */
import { renderMarkdown as md, escapeHtml as esc, bindCodeCopy } from './markdown.js';
import * as Notify from './notify.js';
import { openBrowserCommunity } from './community-local.js?v=20261223-12';

const API = 'https://viora-auth-website.onrender.com';
const SUMMON = /^\s*@viora\b[:,]?[ \t]*/i;
const enc = encodeURIComponent;
let local = null;
const $ = s => document.querySelector(s);
const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const S = readJSON('viora_session', null);

if (S?.token && $('#composer') && $('#acct')) start();

function start() {
  const KEY = 'viora_inbox_thread_' + S.email;
  const state = {
    open: false, view: { type: 'home' }, me: null, prefs: {}, dms: [], communities: [], notes: [], unreadNotes: 0,
    messages: [], thread: readJSON(KEY, []), asking: null, loading: false, offline: false, thinking: ''
  };
  local = openBrowserCommunity({ api: API, session: S });
  let refreshTimer = 0;
  const seen = new Set(), opened = new Set();
  let replyingTo = ''; // the overview thread the next question belongs to

  /* ---------- page furniture ---------- */
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'assets/x/inbox.css?v=20261212-3'; document.head.append(css);
  const bell = document.createElement('button');
  bell.type = 'button'; bell.id = 'ib-bell'; bell.className = 'icon-btn ib-bell';
  bell.setAttribute('aria-label', 'Notifications and messages'); bell.setAttribute('aria-expanded', 'false'); bell.title = 'Notifications and messages';
  bell.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/></svg><span class="ib-badge" hidden></span>';
  $('#acct').before(bell);
  const panel = document.createElement('aside');
  panel.id = 'ib-panel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Notifications and messages');
  panel.innerHTML = '<header class="ib-head"><button type="button" data-ib="back" aria-label="Back" hidden>‹</button><h2></h2><button type="button" data-ib="close" aria-label="Close">×</button></header><div class="ib-body"></div><div class="ib-live" role="status" hidden></div><button type="button" class="ib-target" data-ib="untarget" hidden>Replying in a thread <span aria-hidden="true">×</span></button><form class="ib-form" hidden><textarea rows="1" aria-label="Message"></textarea><button type="submit">Send</button></form>';
  const toasts = document.createElement('div'); toasts.className = 'ib-toasts'; toasts.setAttribute('role', 'status');
  const body = panel.querySelector('.ib-body'), form = panel.querySelector('.ib-form'), box = form.querySelector('textarea');
  const live = panel.querySelector('.ib-live'), title = panel.querySelector('h2'), back = panel.querySelector('[data-ib="back"]');
  document.body.append(panel, toasts);

  /* ---------- this browser's Community data ---------- */
  const api = (path, options) => local.request(path, options);
  async function refresh() {
    try {
      const d = await api('/bootstrap');
      state.me = d.me; state.prefs = d.settings?.notifications || d.me?.settings?.notifications || {}; state.dms = d.dms || []; state.communities = d.communities || [];
      state.notes = d.notifications?.items || []; state.unreadNotes = d.notifications?.unread || 0;
      state.offline = false;
    } catch { state.offline = true; }
    badge(); if (state.open && state.view.type === 'home') draw();
  }
  const soon = () => { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, 1200); };
  const connect = () => local.subscribe((name, data) => { try { onEvent(name, data); } catch (err) { console.warn('[inbox]', err); } });
  /* ---------- events ---------- */
  const scopeOf = d => d.conversationId ? { type: 'dm', id: d.conversationId } : d.channelId ? { type: 'channel', id: d.channelId, communityId: d.communityId } : null;
  const watching = scope => state.open && scope && state.view.type === scope.type && state.view.id === scope.id;
  const channelName = id => { for (const c of state.communities) { const ch = c.channels?.find(x => x.id === id); if (ch) return '#' + ch.name; } return 'a channel'; };
  const firstTime = key => { if (!key) return true; if (seen.has(key)) return false; seen.add(key); if (seen.size > 300) seen.delete(seen.values().next().value); return true; };

  function onEvent(name, d) {
    if (name === 'message' || name === 'message-update' || name === 'message-delete') {
      const scope = scopeOf(d), m = d.message;
      if (watching(scope)) {
        if (name === 'message-delete') state.messages = state.messages.filter(x => x.id !== d.messageId);
        else if (m) upsert(m);
        drawMessages(); markRead();
        if (!document.hidden) { if (m) firstTime(m.id); return; }
      }
      if (name !== 'message' || !m || (!m.ai && m.author?.id === state.me?.id) || !firstTime(m.id)) return;
      const who = m.ai ? 'Viora AI' : m.author?.name || 'Someone';
      const where = scope?.type === 'channel' ? ' in ' + channelName(scope.id) : '';
      soon();
      if (state.prefs[m.ai ? 'ai' : 'messages'] === false) return; // the person's Community notification switches
      announce({ title: who + where, text: m.content || 'Sent an attachment', privateTitle: 'New message on Viora', go: () => scope && openScope(scope) });
      return;
    }
    if (name === 'notification') {
      const n = d.notification; if (!n) return;
      state.notes = [n, ...state.notes].slice(0, 80);
      state.unreadNotes = typeof d.unread === 'number' ? d.unread : state.unreadNotes + 1;
      badge(); if (state.open && state.view.type === 'home') draw();
      const l = n.link || {};
      // Already looking at that chat: mark it read instead of leaving the badge lit.
      if (!document.hidden && (watching({ type: 'dm', id: l.dmId }) || watching({ type: 'channel', id: l.channelId }))) return markRead();
      if (firstTime(l.messageId || n.id)) announce({ title: 'Viora', text: n.text, privateTitle: 'Something new on Viora', go: () => follow(n) });
      return;
    }
    if (name === 'ai-status') {
      if (watching({ type: d.scopeType, id: d.scopeId })) { state.thinking = d.state === 'done' ? '' : 'Viora is thinking…'; status(); }
      return;
    }
    if (name === 'read') {
      const dm = state.dms.find(x => x.id === d.scopeId); if (dm) dm.unread = 0;
      state.notes = state.notes.map(n => (d.readIds || []).includes(n.id) ? { ...n, read: true } : n);
      if (typeof d.unread === 'number') state.unreadNotes = d.unread;
      badge(); if (state.open && state.view.type === 'home') draw();
      return;
    }
    soon();
  }
  /* In-page toast while the person is looking; a browser notification (without the message text) when they are not. */
  function announce({ title: head, text, privateTitle, go }) {
    if (Notify.away()) { void Notify.done({ title: privateTitle, body: 'Open Viora to read it.', tag: 'viora-inbox', url: 'app.html#inbox' }); }
    const t = document.createElement('button'); t.type = 'button'; t.className = 'ib-toast';
    t.innerHTML = `<b>${esc(head)}</b><span>${esc(String(text).slice(0, 140))}</span>`;
    t.onclick = () => { t.remove(); go(); };
    toasts.append(t); while (toasts.children.length > 3) toasts.firstChild.remove();
    setTimeout(() => t.remove(), 7000);
  }
  function badge() {
    // A direct message is one unread message, not a message plus its notification.
    const unreadDms = new Set(state.dms.filter(c => c.unread).map(c => c.id));
    const doubled = state.notes.filter(x => !x.read && unreadDms.has(x.link?.dmId)).length;
    const n = Math.max(0, state.unreadNotes - doubled) + state.dms.reduce((a, c) => a + (c.unread || 0), 0);
    const b = bell.querySelector('.ib-badge'); b.hidden = !n; b.textContent = n > 99 ? '99+' : String(n);
    bell.setAttribute('aria-label', 'Notifications and messages' + (n ? `, ${n} unread` : ''));
  }

  /* ---------- views ---------- */
  function open(view = state.view) {
    state.open = true; panel.hidden = false; document.body.classList.add('ib-open'); bell.setAttribute('aria-expanded', 'true'); setView(view);
  }
  function close() { state.open = false; panel.hidden = true; document.body.classList.remove('ib-open'); bell.setAttribute('aria-expanded', 'false'); bell.focus(); }
  function setView(view) {
    state.view = view; state.messages = []; state.thinking = '';
    state.loading = view.type === 'dm' || view.type === 'channel';
    draw();
    if (state.loading) load(view);
    if (view.type !== 'home') box.focus();
  }
  const openScope = s => open({ type: s.type, id: s.id });
  async function load(view) {
    try {
      const d = await api(`/${view.type === 'dm' ? 'dms' : 'channels'}/${enc(view.id)}/messages`);
      if (state.view !== view) return;
      state.messages = d.messages || []; state.loading = false; drawMessages(); markRead();
    } catch (e) {
      if (state.view !== view) return;
      state.loading = false; body.innerHTML = `<p class="ib-empty">${esc(e.message)}</p>`;
    }
  }
  function markRead() {
    const v = state.view; if (document.hidden || (v.type !== 'dm' && v.type !== 'channel')) return;
    const dm = state.dms.find(x => x.id === v.id); if (dm) { dm.unread = 0; badge(); }
    api(`/${v.type === 'dm' ? 'dms' : 'channels'}/${enc(v.id)}/read`, { method: 'POST' }).catch(() => {});
  }
  function follow(n) {
    if (!n.read) {
      n.read = true; state.unreadNotes = Math.max(0, state.unreadNotes - 1); badge();
      api('/notifications/read', { method: 'POST', body: { ids: [n.id] } }).catch(() => {});
    }
    const l = n.link || {};
    if (l.dmId) return open({ type: 'dm', id: l.dmId });
    if (l.channelId) return open({ type: 'channel', id: l.channelId });
    location.href = 'community.html';
  }
  const when = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); };
  const day = iso => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }); };
  const initials = name => String(name || '?').split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase();
  const viora = '<span class="ib-av ib-ai"><img src="assets/mark.png" alt=""></span>';
  const avatar = m => m.ai ? viora : `<span class="ib-av">${m.author?.avatar ? `<img src="${esc(m.author.avatar)}" alt="">` : esc(initials(m.author?.name))}</span>`;
  const message = (m, extra = '') => `<article class="ib-msg">${avatar(m)}<div class="ib-main"><div class="ib-meta"><b>${esc(m.ai ? 'Viora AI' : m.author?.name || 'Someone')}</b><time>${esc(when(m.createdAt))}</time>${m.private ? '<small>only you</small>' : ''}</div>${m.replyTo ? `<div class="ib-quote"><b>${esc(m.replyTo.author)}</b> ${esc(m.replyTo.content || '')}</div>` : ''}<div class="ib-md">${m.deleted ? '<i>This message was deleted.</i>' : m.html ?? md(m.content || '')}</div>${m.attachments?.length ? `<a class="ib-more" href="community.html#${state.view.type === 'dm' ? 'dm=' + enc(state.view.id) : ''}">View ${m.attachments.length} attachment${m.attachments.length > 1 ? 's' : ''}</a>` : ''}${extra}</div></article>`;
  function highlight(root) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    while (walk.nextNode()) if (!walk.currentNode.parentElement.closest('code,pre,a') && /(^|\s)@[\w-]/.test(walk.currentNode.nodeValue)) nodes.push(walk.currentNode);
    for (const node of nodes) {
      const parts = node.nodeValue.split(/((?<=^|\s)@[\w-]+)/i);
      node.replaceWith(...parts.map((p, i) => { if (!(i % 2)) return p; const s = document.createElement('span'); s.className = 'ib-mention'; s.textContent = p; return s; }));
    }
  }
  const dated = (list, render) => { let last = ''; return list.map(m => { const d = day(m.createdAt), line = d !== last ? `<div class="ib-day"><span>${esc(d)}</span></div>` : ''; last = d; return line + render(m); }).join(''); };

  function upsert(m) { const i = state.messages.findIndex(x => x.id === m.id); if (i >= 0) state.messages[i] = m; else state.messages.push(m); }
  function drawMessages() {
    const stick = body.scrollHeight - body.scrollTop - body.clientHeight < 80 || !body.querySelector('.ib-msg');
    body.innerHTML = state.messages.length ? dated(state.messages, m => message(m)) : '<p class="ib-empty">No messages yet. Say hello, or type @viora to ask Viora here.</p>';
    body.querySelectorAll('.ib-md').forEach(highlight); bindCodeCopy(body);
    if (stick) body.scrollTop = body.scrollHeight;
  }
  /* One thread per question: the question, then "N replies · Last reply …" that opens Viora's answer and the follow-ups. */
  const threadId = t => t.root || t.id;
  const ago = iso => { const m = Math.floor((Date.now() - Date.parse(iso)) / 60e3); return !(m >= 1) ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.floor(m / 60) + 'h ago' : Math.floor(m / 1440) + 'd ago'; };
  function drawThread() {
    const me = { name: state.me?.name || S.name || 'You', avatar: state.me?.avatar };
    const asked = t => message({ author: me, createdAt: t.createdAt, content: t.q });
    const answer = t => message({ ai: true, createdAt: t.answeredAt || t.createdAt, content: t.a || (t.pending ? '…' : '') });
    const threads = new Map();
    for (const t of state.thread) threads.set(threadId(t), [...(threads.get(threadId(t)) || []), t]);
    const html = [...threads].map(([id, turns]) => {
      const first = turns[0], last = turns[turns.length - 1], count = turns.length * 2 - 1, open = opened.has(id);
      const faces = (turns.length > 1 ? avatar({ author: me }) : '') + viora;
      return `<section class="ib-thread">${asked(first)}<div class="ib-under"><button type="button" class="ib-replies" data-ib="toggle" data-id="${esc(id)}" aria-expanded="${open}"><span class="ib-faces">${faces}</span><b>${count} ${count === 1 ? 'reply' : 'replies'}</b><small>${last.pending ? 'Viora is thinking…' : 'Last reply ' + ago(last.answeredAt || last.createdAt)}</small></button>`
        + (open ? `<div class="ib-reply">${answer(first)}${turns.slice(1).map(t => asked(t) + answer(t)).join('')}<button type="button" class="ib-again" data-ib="reply" data-id="${esc(id)}">Reply to Viora…</button></div>` : '') + '</div></section>';
    }).join('');
    const stick = body.scrollHeight - body.scrollTop - body.clientHeight < 80;
    body.innerHTML = html || '<p class="ib-empty">Ask Viora anything. Each question gets its own thread, private to you and saved in this browser.</p>';
    body.querySelectorAll('.ib-md').forEach(highlight); bindCodeCopy(body);
    if (stick) body.scrollTop = body.scrollHeight;
  }
  function drawHome() {
    const perm = Notify.permission();
    const dms = state.dms.map(c => `<button type="button" class="ib-row" data-ib="dm" data-id="${esc(c.id)}">${avatar({ author: { name: c.name, avatar: c.avatar } })}<span><b>${esc(c.name)}</b><small>${esc(c.last?.content || 'No messages yet')}</small></span>${c.unread ? `<em>${c.unread}</em>` : ''}</button>`).join('');
    const notes = state.notes.slice(0, 30).map(n => `<button type="button" class="ib-row ${n.read ? '' : 'new'}" data-ib="note" data-id="${esc(n.id)}"><i></i><span><b>${esc(n.text)}</b><small>${esc(day(n.at))}, ${esc(when(n.at))}</small></span></button>`).join('');
    body.innerHTML = `<button type="button" class="ib-row" data-ib="viora">${viora}<span><b>Viora AI overview</b><small>Ask anything, privately</small></span></button>`
      + (perm === 'default' ? '<button type="button" class="ib-allow" data-ib="allow">Turn on desktop notifications</button>' : '')
      + (perm === 'denied' ? '<p class="ib-empty">Desktop notifications are blocked in your browser settings.</p>' : '')
      + (state.offline ? '<p class="ib-empty">Messages could not be loaded. Viora will try again.</p>' : '')
      + (dms ? '<h3>Messages</h3>' + dms : '')
      + '<h3>Notifications</h3>' + (notes || '<p class="ib-empty">Nothing new yet.</p>')
      + '<a class="ib-more" href="community.html">Open Viora Community</a>';
  }
  function status() { live.hidden = !state.thinking; live.textContent = state.thinking; }
  function draw() {
    const v = state.view, home = v.type === 'home';
    back.hidden = home; form.hidden = home;
    title.textContent = home ? 'Inbox' : v.type === 'viora' ? 'Viora AI overview' : v.type === 'dm' ? state.dms.find(x => x.id === v.id)?.name || 'Messages' : channelName(v.id);
    box.placeholder = v.type === 'viora' ? 'Ask Viora…' : 'Message, or @viora to ask Viora';
    panel.classList.toggle('ib-overview', v.type === 'viora');
    panel.querySelector('.ib-target').hidden = !(v.type === 'viora' && replyingTo);
    status();
    if (home) drawHome();
    else if (v.type === 'viora') drawThread();
    else if (state.loading) body.innerHTML = '<p class="ib-empty">Loading…</p>';
    else drawMessages();
  }

  /* ---------- the private Viora thread ---------- */
  const save = () => { state.thread = state.thread.slice(-30); try { localStorage.setItem(KEY, JSON.stringify(state.thread)); } catch {} };
  async function ask(q, root = '') {
    if (state.asking) return false;
    const turn = { id: Date.now().toString(36), q, a: '', createdAt: new Date().toISOString(), pending: true };
    const history = (root ? state.thread.filter(t => threadId(t) === root) : state.thread).slice(-6).filter(t => t.a && !t.failed).flatMap(t => [{ role: 'user', content: t.q }, { role: 'assistant', content: t.a }]);
    if (root) turn.root = root;
    state.thread.push(turn); state.asking = turn; opened.add(threadId(turn));
    const paint = () => { if (state.open && state.view.type === 'viora') drawThread(); };
    body.scrollTop = body.scrollHeight;
    paint();
    let answer = '', frame = 0;
    try {
      const r = await fetch(API + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.token }, body: JSON.stringify({ assistant: 'flash', web: false, messages: [...history, { role: 'user', content: q }] }), signal: AbortSignal.timeout(90000) });
      if (!r.ok || !r.body) throw new Error((await r.json().catch(() => ({}))).error || 'Viora could not answer right now.');
      const reader = r.body.getReader(), decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { done, value } = await reader.read();
        buffer += done ? decoder.decode() + '\n' : decoder.decode(value, { stream: true });
        const lines = buffer.split('\n'); buffer = lines.pop();
        for (const line of lines) {
          if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
          let item; try { item = JSON.parse(line.slice(5)); } catch { continue; }
          answer += item.choices?.[0]?.delta?.content || '';
          if (item.viora_incomplete) turn.failed = true;
        }
        turn.a = answer;
        if (!frame) frame = requestAnimationFrame(() => { frame = 0; paint(); });
        if (done) break;
      }
      if (!answer) throw new Error('Viora did not write anything. Please try again.');
      if (turn.failed) turn.a += '\n\n⚠️ This answer was cut short.';
    } catch (e) {
      turn.failed = true;
      turn.a = (answer ? answer + '\n\n' : '') + '⚠️ ' + (e.name === 'TimeoutError' ? 'Viora took too long. Please try again.' : e.message);
    }
    cancelAnimationFrame(frame);
    turn.pending = false; turn.answeredAt = new Date().toISOString(); state.asking = null; save(); paint();
    if (!(state.open && state.view.type === 'viora') || Notify.away())
      announce({ title: 'Viora replied', text: turn.a, privateTitle: 'Viora has replied', go: () => open({ type: 'viora' }) });
    return true;
  }

  /* ---------- input ---------- */
  bell.addEventListener('click', () => { if (state.open) return close(); open({ type: 'home' }); refresh(); });
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-ib]'); if (!b) return;
    e.stopPropagation();
    const { ib, id } = b.dataset;
    if (ib === 'close') close();
    else if (ib === 'back') setView({ type: 'home' });
    else if (ib === 'viora') setView({ type: 'viora' });
    else if (ib === 'dm') setView({ type: 'dm', id });
    else if (ib === 'note') { const n = state.notes.find(x => x.id === id); if (n) follow(n); }
    else if (ib === 'allow') Notify.ask().then(draw);
    else if (ib === 'toggle') { if (!opened.delete(id)) opened.add(id); drawThread(); }
    else if (ib === 'reply') { replyingTo = id; panel.querySelector('.ib-target').hidden = false; box.focus(); }
    else if (ib === 'untarget') { replyingTo = ''; b.hidden = true; box.focus(); }
  });
  panel.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') close(); });
  box.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const text = box.value.trim(), v = state.view; if (!text) return;
    if (v.type === 'viora') {
      if (state.asking) return;
      box.value = ''; const q = text.replace(SUMMON, '').trim(), root = replyingTo; replyingTo = ''; panel.querySelector('.ib-target').hidden = true; if (q) void ask(q, root); return;
    }
    box.value = '';
    try {
      const out = await api(`/${v.type === 'dm' ? 'dms' : 'channels'}/${enc(v.id)}/messages`, { method: 'POST', body: { content: text, attachments: [] } });
      if (state.view === v) { upsert(out.message); drawMessages(); }
    } catch (err) {
      if (state.view === v) { box.value = text; state.thinking = err.message; status(); }
    }
  });

  addEventListener('visibilitychange', () => { if (!document.hidden) { local.tick().catch(() => {}); refresh(); markRead(); } });

  // A clicked desktop notification can point an already open page at #inbox.
  addEventListener('hashchange', () => { if (location.hash === '#inbox') open({ type: 'home' }); });

  refresh().then(() => { if (location.hash === '#inbox') open({ type: 'home' }); });
  connect();
}

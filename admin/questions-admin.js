/* Admin → Chat questions. Shows the questions Viora wrote for the empty-chat screen in app.html, when the next set is due,
   and lets an administrator ask Viora to write a new set now. Talks only to the protected /api/admin/starters routes on
   viora-auth, which check the administrator session on every call and audit-log a manual rewrite. */
(() => {
  'use strict';
  const API = 'https://viora-auth-website.onrender.com';
  const $ = (s, r = document) => r.querySelector(s);
  const token = () => { try { return sessionStorage.getItem('viora_admin_session') || JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; } };
  const el = (tag, props = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v); }
    for (const kid of kids) if (kid) n.append(kid);
    return n;
  };
  const when = ms => { const d = new Date(ms); return Number.isFinite(ms) && !isNaN(d) ? d.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'; };
  const left = ms => {
    if (!(ms > 0)) return 'Due now';
    const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s % 60).padStart(2, '0')}s`;
  };
  const SOURCE = { live: 'Written from live headlines', fallback: 'Help prompts only (headlines unreachable)', unavailable: 'Unavailable' };

  let root, data = null, timer = 0, busy = false, message = '';

  async function api(path, options = {}) {
    const res = await fetch(API + path, { ...options, headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' }, cache: 'no-store' });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(body.error || 'Request failed (HTTP ' + res.status + ').'); e.body = body; throw e; }
    return body;
  }

  function promptRow(p) {
    return el('li', { class: 'q-row' },
      el('span', { text: p.text }),
      el('span', { class: 'subtle', text: p.kind === 'trending' ? ' · Trending' : ' · Help' }));
  }

  function render() {
    if (!root) return;
    const kids = [];
    if (message) kids.push(el('div', { class: 'notice', role: 'status', text: message }));
    if (!data) { kids.push(el('p', { class: 'subtle', text: 'Loading…' })); root.replaceChildren(...kids); return; }
    const cur = data.current, ttlH = Math.round((data.ttlMs || 0) / 36e5 * 10) / 10;
    const remaining = cur ? cur.refreshAt - Date.now() : 0;

    const status = el('article', { class: 'card' },
      el('div', { class: 'card-head' }, el('h3', { text: 'Right now' }), el('span', { class: 'subtle', text: `New set every ${ttlH} hours` })),
      el('div', { class: 'card-body' },
        el('p', { text: cur ? `Written ${when(cur.generatedAt)} · next set in ${left(remaining)}` : 'No set has been written since the server started.' }),
        cur ? el('p', { class: 'subtle', text: SOURCE[cur.source] || cur.source }) : null,
        data.lastBuild && !data.lastBuild.ok ? el('p', { class: 'subtle', text: `Last attempt (${when(data.lastBuild.at)}) did not get fresh topics. ${data.lastBuild.reason || data.lastBuild.error || ''} ${cur?.source === 'live' ? 'The previous topics stay in use' : 'People see the built-in help prompts until a build works'}, and Viora tries again in a few minutes.`.replace(/\s+/g, ' ') }) : null,
        (() => {
          const b = el('button', { class: 'btn primary', type: 'button', id: 'questions-write-now', text: busy || data.building ? 'Viora is writing…' : 'Write new questions now' });
          if (busy || data.building) b.disabled = true;
          b.addEventListener('click', writeNow);
          return b;
        })()));

    const list = el('article', { class: 'card' },
      el('div', { class: 'card-head' }, el('h3', { text: 'Questions people see' })),
      el('div', { class: 'card-body' }, cur?.prompts?.length ? el('ol', {}, ...cur.prompts.map(promptRow)) : el('p', { class: 'subtle', text: 'Nothing yet. People see the built-in prompts until Viora writes a set.' })));

    const past = (data.history || []).slice(1);
    const history = el('article', { class: 'card' },
      el('div', { class: 'card-head' }, el('h3', { text: 'Earlier sets' }), el('span', { class: 'subtle', text: 'Kept in memory only; cleared when the server restarts' })),
      el('div', { class: 'card-body' }, past.length
        ? el('div', {}, ...past.map(set => el('details', {}, el('summary', { text: when(set.generatedAt) }), el('ol', {}, ...set.prompts.map(promptRow)))))
        : el('p', { class: 'subtle', text: 'No earlier sets yet.' })));
    kids.push(status, list, history);
    root.replaceChildren(...kids);
  }

  async function load() {
    root = $('#questions-admin'); if (!root) return;
    if (!root.dataset.ready) { root.dataset.ready = '1'; $('#questions-refresh')?.addEventListener('click', load); }
    try { data = await api('/api/admin/starters'); message = ''; }
    catch (e) { message = e.message; }
    render();
    clearInterval(timer);
    timer = setInterval(() => { if (!document.body.contains(root) || !$('#view-questions')?.classList.contains('active')) { clearInterval(timer); return; } render(); }, 1000);
  }

  async function writeNow() {
    if (busy) return;
    busy = true; message = ''; render();
    try {
      data = await api('/api/admin/starters/refresh', { method: 'POST', body: '{}' });
      message = data.ok ? 'Viora wrote a new set from today’s headlines.' : 'Viora could not write a new set. The reason is shown under “Right now”.';
    } catch (e) {
      if (e.body?.current !== undefined) data = e.body;
      message = e.message;
    }
    busy = false; render();
  }

  window.VioraQuestionsAdmin = { load };
})();

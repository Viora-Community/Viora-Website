/* Viora Plugins UI: marketplace, discover, connected, plugin details and the GitHub repository browser.
   No build step, no dependencies. Everything shown from a plugin or from GitHub is untrusted text: it is only ever put into the page with
   textContent / attributes (never innerHTML), and links from it are used only when they are https. */
const API = 'https://viora-auth-website.onrender.com';
const GITHUB_INSTALL_URL = 'https://github.com/apps/viora-ai-website/installations/new'; // used when the server sends no install link
const $ = s => document.querySelector(s);
const root = $('#pl-root');

const session = () => { try { const s = JSON.parse(localStorage.getItem('viora_session') || 'null'); return s && s.token ? s : null; } catch { return null; } };
const state = { token: session()?.token || '', catalog: null };

/* replaceChildren would print null and arrays as text ("null", "[object HTMLDivElement]"), so flatten and drop empties first. */
const put = (el, ...kids) => el.replaceChildren(...kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false));
/* ---------- tiny DOM builder ---------- */
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
const ICONS = {
  github: 'M6 3v12M18 9a3 3 0 100-6 3 3 0 000 6zM6 21a3 3 0 100-6 3 3 0 000 6zM18 9a9 9 0 01-9 9',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-4.5-4.5',
  drive: 'M12 3l8 14H4L12 3zM4 17l3 4h10l3-4M9 12h6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  slack: 'M9 4L7 20M17 4l-2 16M4 9h16M3 15h16',
  discord: 'M5 6c2-1 4-1.5 7-1.5S17 5 19 6l2 11c-2 1.5-4 2-6 2l-1-2h-4l-1 2c-2 0-4-.5-6-2L5 6zM9 12h.01M15 12h.01',
  notion: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',
  api: 'M8 4C5 4 5 7 5 9s0 3-2 3c2 0 2 1 2 3s0 5 3 5M16 4c3 0 3 3 3 5s0 3 2 3c-2 0-2 1-2 3s0 5-3 5',
  mcp: 'M9 3v5M15 3v5M6 8h12v4a6 6 0 01-12 0V8zM12 18v3'
};
const LOGOS = new Set(['github', 'drive', 'calendar', 'slack', 'discord', 'notion', 'mcp']); // company logos in /assets/plugins/logos/
function icon(name, big) {
  if (LOGOS.has(name)) return h('span', { class: 'pl-icon logo' + (big ? ' lg' : '') }, h('img', { src: `/assets/plugins/logos/${name}.svg`, alt: '' }));
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.7'); svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round'); svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path'); path.setAttribute('d', ICONS[name] || ICONS.api); svg.append(path);
  return h('span', { class: 'pl-icon' + (big ? ' lg' : '') }, svg);
}
const safeUrl = u => (typeof u === 'string' && /^https:\/\//i.test(u)) ? u : '';
const extLink = (href, text) => safeUrl(href) ? h('a', { href: safeUrl(href), target: '_blank', rel: 'noopener noreferrer', text }) : h('span', { text });

function toast(message, kind = '') {
  const el = h('div', { class: 'pl-toast ' + kind, text: message });
  $('#pl-toasts').append(el); setTimeout(() => el.remove(), 6500);
}
function ask({ title, text, confirm = 'Confirm', danger = false, detail }) {
  return new Promise(done => {
    const dlg = h('dialog', { class: 'pl-dialog', 'aria-labelledby': 'pl-dlg-t' },
      h('h2', { id: 'pl-dlg-t', text: title }), h('p', { text }), detail ? h('pre', { class: 'pl-code', text: detail }) : null,
      h('div', { class: 'pl-dialog-actions' },
        h('button', { class: 'pl-btn', type: 'button', text: 'Cancel', onclick: () => dlg.close('no') }),
        h('button', { class: 'pl-btn ' + (danger ? 'danger' : 'primary'), type: 'button', text: confirm, onclick: () => dlg.close('yes') })));
    dlg.addEventListener('close', () => { dlg.remove(); done(dlg.returnValue === 'yes'); });
    document.body.append(dlg); dlg.showModal();
  });
}

/* ---------- API ---------- */
async function api(path, { method = 'GET', body } = {}) {
  let res;
  try { res = await fetch(API + path, { method, headers: { Authorization: 'Bearer ' + state.token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(45000) }); }
  catch { return { status: 0, body: { error: 'Viora could not be reached. Check your connection and try again.' } }; }
  const data = await res.json().catch(() => null);
  // A coded 401 is about the plugin, not the Viora session.
  if (res.status === 401 && !(data?.code || data?.error?.code)) { try { localStorage.removeItem('viora_session'); } catch { /* ignore */ } gate('Please sign in again.'); throw new Error('auth'); }
  return { status: res.status, body: data || {} };
}
function gate(message) {
  put(root, h('section', { class: 'pl-panel' }, h('h2', { text: 'Sign in to use plugins' }), h('p', { text: message || 'Plugins connect to your own accounts, so you need to be signed in to Viora.' }),
    h('button', { class: 'pl-btn primary', type: 'button', text: 'Sign in', onclick: () => { try { sessionStorage.setItem('viora_next', location.pathname); } catch { /* storage blocked */ } location.href = '/login.html'; } })));
}

/* ---------- shared pieces ---------- */
const detailHref = p => p.id === 'github' ? '/plugins/github/' : '/plugins/details/?id=' + encodeURIComponent(p.id);
const catName = id => state.catalog?.categories.find(c => c.id === id)?.name || id;
function badges(p) {
  return [
    p.connected ? h('span', { class: 'pl-badge ok' }, h('span', { class: 'pl-dot' }), p.alwaysOn ? 'Always on' : 'Connected') : null,
    p.availability === 'planned' ? h('span', { class: 'pl-badge' }, 'Coming soon') : null,
    p.availability !== 'planned' && !p.connected && p.configured === false ? h('span', { class: 'pl-badge warn' }, 'Setup needed') : null,
    p.featured ? h('span', { class: 'pl-badge feat' }, 'Featured') : null
  ];
}
async function connect(p, btn) {
  if (btn) btn.disabled = true;
  const r = await api(`/api/plugins/${encodeURIComponent(p.id)}/connect`, { method: 'POST' });
  if (r.status === 200 && safeUrl(r.body.url)) { location.href = r.body.url; return; }
  toast(r.body.error || 'Could not start the connection.', 'bad');
  if (btn) btn.disabled = false;
}
async function disconnect(p, btn) {
  const yes = await ask({ title: `Disconnect ${p.name}?`, text: `Viora will stop using ${p.name}, delete its saved authorization and ask ${p.name} to revoke it. You can reconnect any time.`, confirm: 'Disconnect', danger: true });
  if (!yes) return;
  if (btn) btn.disabled = true;
  const r = await api(`/api/plugins/${encodeURIComponent(p.id)}/disconnect`, { method: 'POST' });
  if (r.status !== 200) { toast(r.body.error || 'Could not disconnect.', 'bad'); if (btn) btn.disabled = false; return; }
  toast(r.body.revoked ? `${p.name} disconnected and revoked.` : `${p.name} disconnected. Could not confirm the revoke with ${p.name}; you can also remove Viora in its settings.`, r.body.revoked ? 'ok' : '');
  await load(); render();
}
function actionButtons(p, { link = true } = {}) {
  const out = [];
  if (p.availability === 'planned') out.push(h('button', { class: 'pl-btn sm', type: 'button', disabled: true, text: 'Coming soon' }));
  else if (p.alwaysOn) { /* nothing to connect or disconnect: the server keeps it on for everybody */ }
  else if (p.connected) out.push(h('button', { class: 'pl-btn sm danger', type: 'button', text: 'Disconnect', 'aria-label': 'Disconnect ' + p.name, onclick: e => disconnect(p, e.currentTarget) }));
  else out.push(h('button', { class: 'pl-btn sm primary', type: 'button', text: 'Connect', 'aria-label': 'Connect ' + p.name, disabled: p.configured === false || !state.catalog?.ready, title: p.configured === false ? 'An administrator has to finish setting this up first.' : undefined, onclick: e => connect(p, e.currentTarget) }));
  return out;
}
function card(p) {
  return h('article', { class: 'pl-card' },
    h('div', { class: 'pl-card-head' }, icon(p.icon), h('div', null, h('h3', null, h('a', { href: detailHref(p), text: p.name })), h('span', { class: 'pl-cat', text: catName(p.category) }))),
    h('p', { text: p.description }),
    h('div', { class: 'pl-card-foot' }, h('span', null, ...badges(p)), h('span', null, ...actionButtons(p))));
}
const grid = list => list.length ? h('div', { class: 'pl-grid' }, list.map(card)) : h('div', { class: 'pl-empty', text: 'No plugins match that.' });
function hero(title, text) { return h('section', { class: 'pl-hero' }, h('span', { class: 'pl-eyebrow', text: 'Viora Plugins' }), h('h1', { text: title }), h('p', { text })); }
function tabs(current) {
  return h('nav', { class: 'pl-tabs', 'aria-label': 'Plugin sections' }, [['/plugins/', 'Marketplace', 'marketplace'], ['/plugins/discover/', 'Discover', 'discover'], ['/plugins/connected/', 'Connected', 'connected']].map(([href, label, id]) => h('a', { href, text: label, ...(id === current ? { 'aria-current': 'page' } : {}) })));
}
function setupNote() {
  if (state.catalog && !state.catalog.ready) return h('div', { class: 'pl-note', role: 'alert', text: 'Plugins are not fully set up on this server yet (the administrator needs to set PLUGIN_ENCRYPTION_KEY). You can browse, but connecting is switched off.' });
  return null;
}

/* ---------- views ---------- */
function marketplace() {
  const all = state.catalog.plugins, byId = id => all.find(p => p.id === id);
  const featured = state.catalog.featured.map(byId).filter(Boolean), popular = state.catalog.popular.map(byId).filter(Boolean);
  const shown = new Set([...featured, ...popular].map(p => p.id));
  put(root, hero('Plugins', 'Connect your apps and let Viora work with them directly in chat. You choose what each plugin can see, and Viora asks before it changes anything.'), tabs('marketplace'), setupNote(),
    featured.length ? [h('h2', { class: 'pl-h', text: 'Featured' }), grid(featured)] : null,
    popular.length ? [h('h2', { class: 'pl-h', text: 'Popular' }), grid(popular)] : null,
    ...state.catalog.categories.map(c => { const list = all.filter(p => p.category === c.id && !shown.has(p.id)); return list.length ? [h('h2', { class: 'pl-h', text: c.name }), grid(list)] : null; }));
}
function discover() {
  const params = new URLSearchParams(location.search);
  const f = { q: params.get('q') || '', cat: params.get('cat') || '' };
  const out = h('div'), input = h('input', { type: 'search', id: 'pl-q', placeholder: 'Search plugins', 'aria-label': 'Search plugins', value: f.q, autocomplete: 'off' });
  const chips = h('div', { class: 'pl-chips', role: 'group', 'aria-label': 'Categories' });
  const paint = () => {
    const q = f.q.trim().toLowerCase();
    const list = state.catalog.plugins.filter(p => (!f.cat || p.category === f.cat) && (!q || `${p.name} ${p.description} ${catName(p.category)}`.toLowerCase().includes(q)));
    put(out, h('p', { class: 'pl-cat', role: 'status', text: `${list.length} plugin${list.length === 1 ? '' : 's'}` }), grid(list));
    put(chips, ...[{ id: '', name: 'All' }, ...state.catalog.categories].map(c => h('button', { class: 'pl-chip', type: 'button', text: c.name, 'aria-pressed': String(f.cat === c.id), onclick: () => { f.cat = c.id; paint(); } })));
    const next = new URLSearchParams(); if (f.q) next.set('q', f.q); if (f.cat) next.set('cat', f.cat);
    history.replaceState(null, '', location.pathname + (next.size ? '?' + next : ''));
  };
  input.addEventListener('input', () => { f.q = input.value; paint(); });
  put(root, hero('Discover plugins', 'Search every available integration, or browse by category.'), tabs('discover'), setupNote(),
    h('div', { class: 'pl-tools' }, h('div', { class: 'pl-search' }, h('label', { class: 'pl-sr', for: 'pl-q', text: 'Search plugins' }), input), chips), out);
  paint();
}
async function connected() {
  const mine = state.catalog.plugins.filter(p => p.connected);
  put(root, hero('Connected plugins', 'The apps Viora can use for you right now. Disconnect any of them at any time.'), tabs('connected'), setupNote(),
    mine.length ? grid(mine) : h('div', { class: 'pl-empty' }, h('p', { text: 'Nothing is connected yet.' }), h('a', { class: 'pl-btn primary', href: '/plugins/discover/', text: 'Discover plugins' })),
    h('h2', { class: 'pl-h', text: 'Recent activity' }), h('div', { id: 'pl-hist' }, h('div', { class: 'pl-skel', style: 'height:60px' })));
  const r = await api('/api/plugins/history');
  const list = r.body.history || [];
  put($('#pl-hist'), list.length ? h('div', { class: 'pl-table-wrap' }, h('table', { class: 'pl-table' },
    h('thead', null, h('tr', null, ['When', 'Plugin', 'Action', 'Target', 'Result'].map(t => h('th', { scope: 'col', text: t })))),
    h('tbody', null, list.slice(0, 30).map(x => h('tr', null, h('td', { text: new Date(x.at).toLocaleString() }), h('td', { text: x.plugin }), h('td', { text: x.action.replace(/_/g, ' ') + (x.risk === 'write' ? ' (write)' : '') }), h('td', { text: x.target || '' }),
      h('td', null, h('span', { class: 'pl-badge ' + (x.ok ? 'ok' : 'bad'), text: x.ok ? 'Done' : (x.message || x.code || 'Failed') }))))))) : h('div', { class: 'pl-empty', text: 'No activity yet.' }));
}

async function detail() {
  const id = document.body.dataset.plugin || new URLSearchParams(location.search).get('id') || '';
  const r = await api('/api/plugins/' + encodeURIComponent(id));
  if (r.status !== 200) { put(root, hero('Plugin not found', r.body.error || 'That plugin does not exist.'), h('a', { class: 'pl-btn', href: '/plugins/', text: 'Back to plugins' })); return; }
  const p = r.body;
  const st = p.connected && p.availability === 'available' ? await api(`/api/plugins/${encodeURIComponent(id)}/status`) : { body: {} };
  const s = st.body || {};
  if (s.detailsError?.code === 'reauthorization_required') s.needsReconnect = true;
  document.title = p.name + ' · Viora Plugins';
  const writes = p.actions.filter(a => a.risk === 'write').length;
  const statusPanel = p.availability === 'planned'
    ? h('div', { class: 'pl-note', text: `${p.name} is on the roadmap. The plugin system is ready for it, but there is nothing to connect yet.` })
    : [s.needsReconnect ? h('div', { class: 'pl-note bad', role: 'alert', text: `${p.name} needs to be reconnected (the saved authorization expired or was revoked).` }) : null,
       p.alwaysOn ? h('p', { text: `${p.name} is always available in chat. There is nothing to connect.` }) : p.connected ? h('dl', { class: 'pl-kv' }, h('dt', { text: 'Account' }), h('dd', { text: s.account?.login || 'Connected' }), h('dt', { text: 'Connected' }), h('dd', { text: s.connectedAt ? new Date(s.connectedAt).toLocaleString() : '' })) : h('p', { text: `Connect ${p.name} to let Viora use it in chat.` }),
       s.detailsError ? h('div', { class: 'pl-note', text: s.detailsError.message }) : null];
  put(root, 
    h('a', { class: 'pl-cat', href: '/plugins/', text: '← All plugins' }),
    h('div', { class: 'pl-detail-head' }, icon(p.icon, true), h('div', null, h('h1', { text: p.name }), h('p', { class: 'pl-cat', text: `${catName(p.category)} · version ${p.version}` }), h('div', null, ...badges(p)))),
    h('p', { style: 'color:var(--muted);max-width:70ch', text: p.longDescription || p.description }),
    h('div', { class: 'pl-actions' }, ...actionButtons(p).map(b => { b.classList.remove('sm'); return b; }), s.needsReconnect ? h('button', { class: 'pl-btn primary', type: 'button', text: 'Reconnect', onclick: e => connect(p, e.currentTarget) }) : null),
    setupNote(),
    h('section', { class: 'pl-panel', 'aria-labelledby': 'pl-st' }, h('h2', { id: 'pl-st', text: 'Connection' }), statusPanel, id === 'github' && p.connected ? githubAccess(s, p) : null),
    h('div', { class: 'pl-two' },
      h('section', { class: 'pl-panel', 'aria-labelledby': 'pl-perm' }, h('h2', { id: 'pl-perm', text: 'What it can access' }), h('p', { text: 'Viora asks for the minimum permissions below and nothing else.' }),
        h('ul', { class: 'pl-list' }, p.permissions.map(x => h('li', null, h('b', null, x.label, ' ', h('span', { class: 'pl-badge ' + (x.access === 'write' ? 'warn' : 'ok'), text: x.access === 'write' ? 'Can change things (asks first)' : 'Read only' })), h('span', { text: x.description }))))),
      h('section', { class: 'pl-panel', 'aria-labelledby': 'pl-act' }, h('h2', { id: 'pl-act', text: 'What Viora can do' }), h('p', { text: writes ? `${writes} action${writes === 1 ? '' : 's'} change${writes === 1 ? 's' : ''} something and always ask you to confirm first.` : 'Actions run only when you ask in chat.' }),
        h('ul', { class: 'pl-list' }, p.actions.map(a => h('li', null, h('b', null, a.title, ' ', h('span', { class: 'pl-badge ' + (a.risk === 'write' ? 'warn' : ''), text: a.risk === 'write' ? 'Asks first' : 'Read' })), h('span', { text: a.description })))))),
    p.connected && id === 'github' && !s.needsReconnect ? githubBrowser() : null,
    p.connected ? h('div', { class: 'pl-note ok', text: `Try it in chat: “${id === 'github' ? 'Show my GitHub repositories' : id === 'sherlock' ? 'Find the username alice on social media' : 'Use ' + p.name}”.` }) : null);
}

/* ---------- GitHub: access and repository browser ---------- */
function githubAccess(s) {
  const d = s.details || {};
  const installUrl = safeUrl(d.install_url) || GITHUB_INSTALL_URL;
  return h('div', { style: 'margin-top:14px' },
    h('h3', { text: 'Repositories Viora can see' }),
    (d.installations || []).length
      ? h('ul', { class: 'pl-list' }, d.installations.map(i => h('li', null, h('b', { text: i.account }), h('span', { text: i.repository_selection === 'all' ? 'All repositories in this account. ' : 'Only the repositories you selected. ' }), extLink(i.manage_url, 'Change in GitHub'))))
      : h('div', { class: 'pl-note', text: 'The Viora app is not installed on any account yet, so Viora cannot see any repositories.' }),
    h('div', { class: 'pl-actions' }, h('a', { class: 'pl-btn', href: installUrl, target: '_blank', rel: 'noopener noreferrer', text: (d.installations || []).length ? 'Add another account or repositories' : 'Choose repositories on GitHub' })));
}
const asError = (error, fallback) => typeof error === 'string' ? { message: error } : error || { message: fallback };
const gh = {
  repo: null, tab: 'files', path: '', file: null,
  async run(action, input) {
    const r = await api(`/api/plugins/github/actions/${action}`, { method: 'POST', body: { input } });
    if (r.body.needsConfirmation) {
      const c = r.body.needsConfirmation;
      const yes = await ask({ title: 'Confirm this change', text: c.summary, confirm: 'Confirm and send', detail: c.preview });
      if (!yes) return { cancelled: true };
      const done = await api('/api/plugins/confirm', { method: 'POST', body: { token: c.token } });
      return done.body.ok ? { data: done.body.data } : { error: asError(done.body.error, 'That failed.') };
    }
    if (r.body.ok) return { data: r.body.data };
    return { error: asError(r.body.error, 'Request failed.') };
  }
};
function githubBrowser() {
  const box = h('section', { class: 'pl-panel', 'aria-labelledby': 'pl-br' }, h('h2', { id: 'pl-br', text: 'Browse your repositories' }), h('div', { id: 'pl-gh' }, h('div', { class: 'pl-skel', style: 'height:80px' })));
  queueMicrotask(ghRepos);
  return box;
}
const ghBox = () => $('#pl-gh');
const fail = e => h('div', { class: 'pl-note bad', role: 'alert', text: e?.message || 'That failed.' });
async function ghRepos() {
  gh.repo = null;
  const q = h('input', { type: 'search', placeholder: 'Filter repositories', 'aria-label': 'Filter repositories', autocomplete: 'off' });
  const list = h('div', { class: 'pl-repos' });
  put(ghBox(), h('div', { class: 'pl-tools' }, h('div', { class: 'pl-search' }, q)), list);
  const load = async () => {
    put(list, h('div', { class: 'pl-skel', style: 'height:60px' }));
    const r = await gh.run('list_repositories', { query: q.value.trim() || undefined, limit: 50 });
    if (r.error) return put(list, fail(r.error));
    const d = r.data;
    if (d.needs_install) return put(list, h('div', { class: 'pl-note', text: d.note }), h('a', { class: 'pl-btn primary', href: safeUrl(d.install_url) || GITHUB_INSTALL_URL, target: '_blank', rel: 'noopener noreferrer', text: 'Install on GitHub' }));
    put(list, ...(d.repositories.length ? d.repositories.map(repo => h('button', { class: 'pl-repo', type: 'button', onclick: () => ghOpen(repo.full_name) },
      h('span', null, h('b', { text: repo.full_name }), h('small', { text: repo.description || 'No description' })), h('span', { class: 'pl-badge', text: repo.private ? 'Private' : 'Public' }))) : [h('div', { class: 'pl-empty', text: 'No repositories match.' })]));
  };
  let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 300); });
  await load();
}
function ghOpen(full) { const [owner, repo] = full.split('/'); gh.repo = { owner, repo, full }; gh.tab = 'files'; gh.path = ''; ghView(); }
function ghView() {
  const { owner, repo, full } = gh.repo, base = { owner, repo };
  const body = h('div');
  const tabBtn = (id, label) => h('button', { class: 'pl-chip', type: 'button', text: label, 'aria-pressed': String(gh.tab === id), onclick: () => { gh.tab = id; gh.path = ''; ghView(); } });
  put(ghBox(), 
    h('div', { class: 'pl-actions', style: 'margin:0 0 10px' }, h('button', { class: 'pl-btn sm', type: 'button', text: '← Repositories', onclick: ghRepos }), h('b', { text: full })),
    h('div', { class: 'pl-sub-tabs', role: 'group', 'aria-label': 'Repository sections' }, tabBtn('files', 'Files'), tabBtn('commits', 'Commits'), tabBtn('issues', 'Issues'), tabBtn('pulls', 'Pull requests')), body);
  const loading = () => put(body, h('div', { class: 'pl-skel', style: 'height:70px' }));
  const row = (title, sub, href) => h('li', null, h('b', null, href ? extLink(href, title) : title), h('span', { text: sub }));
  if (gh.tab === 'files') (async () => {
    loading();
    const crumbs = h('div', { class: 'pl-crumbs' }, h('button', { type: 'button', text: repo, onclick: () => { gh.path = ''; ghView(); } }),
      ...gh.path.split('/').filter(Boolean).flatMap((seg, i, arr) => ['/', h('button', { type: 'button', text: seg, onclick: () => { gh.path = arr.slice(0, i + 1).join('/'); ghView(); } })]));
    const r = await gh.run('list_files', { ...base, path: gh.path || undefined });
    if (r.error) return put(body, crumbs, fail(r.error));
    const entries = [...r.data.entries].sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'dir' ? -1 : 1));
    const viewer = h('div');
    put(body, crumbs, h('div', null, entries.map(e => h('button', { class: 'pl-file', type: 'button', onclick: async () => {
      if (e.type === 'dir') { gh.path = e.path; return ghView(); }
      put(viewer, h('div', { class: 'pl-skel', style: 'height:60px' }));
      const f = await gh.run('read_file', { ...base, path: e.path });
      put(viewer, f.error ? fail(f.error) : h('div', null, h('p', { class: 'pl-cat', text: `${e.path} · ${f.data.size} bytes${f.data.truncated ? ' · shortened' : ''}` }), h('pre', { class: 'pl-code', text: f.data.content })));
    } }, e.type === 'dir' ? '📁' : '📄', e.name))), viewer);
  })();
  if (gh.tab === 'commits') (async () => { loading(); const r = await gh.run('list_commits', { ...base, limit: 20 }); put(body, r.error ? fail(r.error) : r.data.commits.length ? h('ul', { class: 'pl-list' }, r.data.commits.map(c => row(c.message, `${c.sha} · ${c.author} · ${c.date ? new Date(c.date).toLocaleDateString() : ''}`, c.url))) : h('div', { class: 'pl-empty', text: 'No commits.' })); })();
  if (gh.tab === 'issues') (async () => {
    loading();
    const r = await gh.run('list_issues', { ...base, limit: 25 });
    const title = h('input', { id: 'pl-it', maxlength: '200', required: true, autocomplete: 'off' }), text = h('textarea', { id: 'pl-ib', maxlength: '8000' });
    const form = h('form', { class: 'pl-form', onsubmit: async e => {
      e.preventDefault(); if (title.value.trim().length < 3) return toast('Give the issue a title of at least 3 characters.', 'bad');
      const out = await gh.run('create_issue', { ...base, title: title.value.trim(), body: text.value.trim() || undefined });
      if (out.cancelled) return;
      if (out.error) return toast(out.error.message, 'bad');
      toast(`Issue #${out.data.number} created.`, 'ok'); ghView();
    } }, h('label', { for: 'pl-it' }, 'Title', title), h('label', { for: 'pl-ib' }, 'Description (optional)', text), h('div', { class: 'pl-actions', style: 'margin:0' }, h('button', { class: 'pl-btn primary', type: 'submit', text: 'Review and create issue' })));
    put(body, r.error ? fail(r.error) : r.data.issues.length ? h('ul', { class: 'pl-list' }, r.data.issues.map(i => row(`#${i.number} ${i.title}`, `${i.state} · ${i.author?.login || ''} · ${i.comments} comments`, i.url))) : h('div', { class: 'pl-empty', text: 'No open issues.' }), h('h3', { text: 'New issue' }), form);
  })();
  if (gh.tab === 'pulls') (async () => {
    loading();
    const r = await gh.run('list_pull_requests', { ...base, state: 'open', limit: 25 });
    const out = h('div');
    put(body, r.error ? fail(r.error) : r.data.pull_requests.length ? h('ul', { class: 'pl-list' }, r.data.pull_requests.map(p => h('li', null, h('b', null, extLink(p.url, `#${p.number} ${p.title}`)), h('span', { text: `${p.head} → ${p.base} · ${p.author?.login || ''}${p.draft ? ' · draft' : ''} ` }),
      h('button', { class: 'pl-btn sm', type: 'button', text: 'Show details', style: 'margin-top:8px', onclick: async () => {
        put(out, h('div', { class: 'pl-skel', style: 'height:60px' }));
        const d = await gh.run('get_pull_request', { ...base, number: p.number });
        put(out, d.error ? fail(d.error) : h('div', { class: 'pl-panel' }, h('h3', { text: `#${d.data.number} ${d.data.title}` }), h('p', { class: 'pl-cat', text: `+${d.data.additions} −${d.data.deletions} in ${d.data.changed_files} files · ${d.data.commits} commits` }), h('pre', { class: 'pl-code', text: d.data.body || 'No description.' }), h('p', { class: 'pl-cat', text: 'To get a written summary, ask Viora in chat: “Summarize pull request #' + d.data.number + ' in ' + full + '”.' })));
      } })))) : h('div', { class: 'pl-empty', text: 'No open pull requests.' }), out);
  })();
}

/* ---------- boot ---------- */
async function load() { const r = await api('/api/plugins'); if (r.status !== 200) throw new Error(r.body.error || 'Could not load plugins.'); state.catalog = r.body; }
function render() {
  const view = document.body.dataset.view;
  if (view === 'discover') return discover();
  if (view === 'connected') return connected();
  if (view === 'detail') return detail();
  return marketplace();
}
(async function boot() {
  if (!state.token) return gate();
  const who = $('#pl-who'); try { const s = session(); if (s?.email) { who.textContent = s.email; who.hidden = false; } } catch { /* ignore */ }
  const params = new URLSearchParams(location.search);
  try {
    await load();
    if (params.has('connected')) toast('Connected. Viora can now use it in chat.', 'ok');
    else if (params.has('installed')) toast('Repository access updated on GitHub.', 'ok');
    else if (params.has('error')) {
      const e = params.get('error');
      toast({ access_denied: 'You cancelled the connection.', invalid_state: 'That sign-in link expired or was already used. Please try again.', plugin_misconfigured: 'This plugin is not configured on the server yet.' }[e] || 'The connection did not complete. Please try again.', 'bad');
    }
    if (['connected', 'installed', 'error'].some(k => params.has(k))) history.replaceState(null, '', location.pathname);
    await render();
  } catch (e) { if (e.message !== 'auth') put(root, h('div', { class: 'pl-note bad', role: 'alert', text: e.message || 'Plugins could not load.' }), h('button', { class: 'pl-btn', type: 'button', text: 'Try again', onclick: () => location.reload() })); }
})();

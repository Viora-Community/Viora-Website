/* Viora Agents page: pick an agent (or make one), give it a goal, watch it work and keep the result. */
import { esc, safeUrl, render } from './md.js';
import { ic } from './assets/x/ic.js';
import * as Notify from './assets/x/notify.js';

const API = 'https://viora-auth-website.onrender.com';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let token = '';
try { token = JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch {}

const ICONS = ['sparkle', 'search', 'note', 'cap', 'globe', 'check', 'scale', 'mail', 'clipboard', 'help', 'eye', 'clock', 'code', 'bulb', 'cart', 'map'];
const STATUS = { queued: 'Starting', running: 'Working', completed: 'Done', failed: 'Stopped', cancelled: 'Cancelled' };
const ACTIVE = ['queued', 'running'];
const VIEWS = ['home', 'history', 'agent', 'run'];
const state = { data: null, agent: null, run: null, editing: null, filter: 'all', follow: null, poll: 0, seq: 0, watched: '' };

async function api(path, { method = 'GET', body, signal } = {}) {
  const r = await fetch(API + path, { method, signal, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
    .catch(e => { if (e.name === 'AbortError') throw e; throw new Error('Could not reach Viora. Check your connection and try again.'); });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = 'login.html'; throw new Error('signed out'); }
  if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: r.status, code: data.code });
  return data;
}
function notice(msg, ok = false) { const n = $('#notice'); n.textContent = msg || ''; n.hidden = !msg; n.classList.toggle('ok', ok); if (msg) n.scrollIntoView({ block: 'nearest' }); }
const fail = e => { if (e.name !== 'AbortError' && e.message !== 'signed out') notice(e.message); };
/* A button cannot be pressed twice while its work is still running. */
const once = (button, fn) => async event => { event?.preventDefault(); if (button.disabled) return; button.disabled = true; try { await fn(); } catch (e) { fail(e); } finally { button.disabled = false; } };

function ago(iso) {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  if (!Number.isFinite(s)) return '';
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString();
}
const icon = name => ic(ICONS.includes(name) || name === 'bot' ? name : 'bot');
const allAgents = () => [...(state.data?.custom || []), ...(state.data?.builtin || [])];
const isCustom = id => !!state.data?.custom.some(a => a.id === id);

/* ---------- home and history ---------- */
const busy = id => !!state.data?.runs.some(r => r.agentId === id && ACTIVE.includes(r.status));
const card = (a, mine) => `<a class="agent-card" href="#/a/${esc(a.id)}"><span class="card-top"><span class="a-icon lg">${icon(a.icon)}</span><span class="presence${busy(a.id) ? ' busy' : ''}">${busy(a.id) ? 'Working' : 'Ready'}</span></span><span class="a-text"><b>${esc(a.name)}</b><small>${esc(a.description || (mine ? 'Your agent' : ''))}</small></span><span class="card-foot"><span>${mine ? 'Yours' : 'By Viora'}${a.web ? ' · Web' : ''}</span><span class="assign">Open →</span></span></a>`;
const runRow = r => `<a class="run-row" href="#/r/${esc(r.id)}"><span class="a-icon sm">${icon(r.icon)}</span><span class="a-text"><b>${esc(r.goal)}</b><small>${esc(r.agentName)} · ${esc(ago(r.createdAt))}</small></span><span class="tag ${r.status === 'completed' ? 'ok' : r.status === 'failed' ? 'bad' : ''}">${esc(STATUS[r.status] || r.status)}</span></a>`;
function paintLists() {
  if (!state.data) return;
  paintAgents();
  $('#task-cost').textContent = state.data.cost ? `Uses ${state.data.cost} credits. They come back if the agent does not finish.` : '';
  const runs = state.data.runs;
  $('#stats').innerHTML = [['Agents', allAgents().length], ['In progress', runs.filter(r => ACTIVE.includes(r.status)).length], ['Recently completed', runs.filter(r => r.status === 'completed').length]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  $('#recent').hidden = !runs.length;
  $('#recent-list').innerHTML = runs.slice(0, 4).map(runRow).join('');
  $('#history-list').innerHTML = runs.length ? runs.map(runRow).join('') : '<p class="muted">Nothing here yet. Pick an agent and give it a goal.</p>';
}
function paintAgents() {
  if (!state.data) return;
  const q = $('#agent-search').value.trim().toLowerCase(), match = a => !q || `${a.name} ${a.description || ''}`.toLowerCase().includes(q);
  const mine = state.filter === 'viora' ? [] : state.data.custom.filter(match), ours = state.filter === 'mine' ? [] : state.data.builtin.filter(match);
  const create = q || state.filter === 'viora' ? '' : `<button type="button" class="agent-card new" id="new-agent"><span class="a-icon lg">${ic('plus')}</span><span class="a-text"><b>New agent</b><small>Set one up from scratch.</small></span></button>`;
  $('#agent-grid').innerHTML = create + mine.map(a => card(a, true)).join('') + ours.map(a => card(a, false)).join('') || '<p class="muted">No agents match.</p>';
  const add = $('#new-agent'); if (add) add.onclick = () => openDialog(null);
}
$('#agent-search').oninput = paintAgents;
$$('[data-filter]').forEach(b => { b.onclick = () => { state.filter = b.dataset.filter; $$('[data-filter]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); paintAgents(); }; });
async function refresh() {
  state.data = await api('/api/agents');
  paintLists();
}

/* ---------- one agent ---------- */
function showAgent(a) {
  const changed = state.agent?.id !== a.id;
  state.agent = a;
  $('#a-icon').innerHTML = icon(a.icon);
  const past = state.data.runs.filter(r => r.agentId === a.id);
  $('#a-facts').innerHTML = [['Status', busy(a.id) ? 'Working' : 'Ready'], ['Made by', isCustom(a.id) ? 'You' : 'Viora'], ['Web search', a.web ? 'On by default' : 'Off by default'], ['Recent tasks', past.length]].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
  $('#a-recent').hidden = !past.length;
  $('#a-runs').innerHTML = past.slice(0, 5).map(runRow).join('');
  $('#a-name').textContent = a.name;
  $('#a-desc').textContent = a.description || '';
  $('#a-manage').hidden = !isCustom(a.id);
  $('#goal').placeholder = a.examples?.[0] ? `e.g. ${a.examples[0]}` : 'Describe your goal. The more detail, the better.';
  if (changed) { $('#goal').value = ''; $('#use-web').checked = !!a.web; }
  $('#examples').innerHTML = (a.examples || []).map(x => `<button type="button" class="chip-btn">${esc(x)}</button>`).join('');
  $$('#examples .chip-btn').forEach((b, i) => { b.onclick = () => { $('#goal').value = a.examples[i]; $('#goal').focus(); }; });
  $('#cost').textContent = state.data.cost ? `Uses ${state.data.cost} credits. They come back if the agent does not finish.` : '';
}
async function startRun(body) {
  Notify.askOnce(); notice('');
  const run = await api('/api/agents/runs', { method: 'POST', body });
  state.run = run; state.watched = run.id;
  location.hash = '#/r/' + run.id;
  refresh().catch(() => {});
}
$('#goal-form').onsubmit = once($('#run-btn'), async () => {
  const goal = $('#goal').value.trim();
  if (goal.length < 4) { notice('Tell the agent what you want done.'); $('#goal').focus(); return; }
  await startRun({ agentId: state.agent.id, goal, web: $('#use-web').checked });
  $('#goal').value = '';
});
$('#goal').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#goal-form').requestSubmit(); });

/* ---------- create / edit an agent ---------- */
const IDEAS = ['Plan a 3-day trip to Washington DC on a budget', 'Teach me photosynthesis with a short quiz', 'Best headphones for school under $50'];
$('#task-ideas').innerHTML = IDEAS.map(x => `<button type="button" class="chip-btn">${esc(x)}</button>`).join('');
$$('#task-ideas .chip-btn').forEach((b, i) => { b.onclick = () => { $('#task').value = IDEAS[i]; $('#task').focus(); }; });
$('#task-form').onsubmit = once($('#task-btn'), async () => {
  const goal = $('#task').value.trim();
  if (goal.length < 4) { notice('Tell Viora what you want done.'); $('#task').focus(); return; }
  await startRun({ agentId: 'auto', goal });
  $('#task').value = '';
});
function pickIcon(name) { $$('#icons button').forEach(b => b.setAttribute('aria-checked', String(b.dataset.icon === name))); }
const pickedIcon = () => $('#icons [aria-checked="true"]')?.dataset.icon || 'sparkle';
$('#icons').innerHTML = ICONS.map(n => `<button type="button" role="radio" aria-checked="false" aria-label="${n}" data-icon="${n}">${ic(n)}</button>`).join('');
$$('#icons button').forEach(b => { b.onclick = () => pickIcon(b.dataset.icon); });
function fillDialog(a) {
  $('#f-name').value = a.name || ''; $('#f-desc').value = a.description || ''; $('#f-instructions').value = a.instructions || '';
  $('#f-web').checked = !!a.web; pickIcon(a.icon || 'sparkle');
}
function dialogError(msg) { const p = $('#dlg-error'); p.textContent = msg || ''; p.hidden = !msg; }
function openDialog(agent) {
  state.editing = agent;
  $('#dlg-title').textContent = agent ? 'Edit your agent' : 'Create your agent';
  $('#idea').value = ''; dialogError(''); fillDialog(agent || {});
  $('#agent-dlg').showModal();
}
$('#dlg-cancel').onclick = () => $('#agent-dlg').close();
const draft = once($('#draft'), async () => {
  const idea = $('#idea').value.trim();
  if (idea.length < 6) return dialogError('Say what your agent should help with.');
  const label = $('#draft').textContent; $('#draft').textContent = 'Writing…'; dialogError('');
  try { fillDialog(await api('/api/agents/draft', { method: 'POST', body: { idea } })); }
  catch (e) { dialogError(e.message); }
  finally { $('#draft').textContent = label; }
});
$('#draft').onclick = draft;
$('#idea').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); draft(); } });
const saveButton = $('#agent-form button[type="submit"]');
$('#agent-form').onsubmit = once(saveButton, async () => {
  const body = { name: $('#f-name').value, description: $('#f-desc').value, instructions: $('#f-instructions').value, web: $('#f-web').checked, icon: pickedIcon() };
  const editing = state.editing;
  try {
    const saved = await api(editing ? '/api/agents/' + editing.id : '/api/agents', { method: editing ? 'PUT' : 'POST', body });
    await refresh();
    $('#agent-dlg').close();
    state.agent = null;
    if (location.hash === '#/a/' + saved.id) route(); else location.hash = '#/a/' + saved.id;
  } catch (e) { dialogError(e.message); }
});
function confirmDelete(text) {
  const d = $('#confirm-dlg');
  $('#confirm-text').textContent = text; d.returnValue = ''; d.showModal();
  return new Promise(ok => d.addEventListener('close', () => ok(d.returnValue === 'yes'), { once: true }));
}
$('#a-edit').onclick = e => { e.preventDefault(); openDialog(state.data.custom.find(a => a.id === state.agent.id)); };
$('#a-delete').onclick = once($('#a-delete'), async () => {
  if (!(await confirmDelete(`Delete "${state.agent.name}"?`))) return;
  await api('/api/agents/' + state.agent.id, { method: 'DELETE' });
  await refresh(); location.hash = '#/';
});

/* ---------- a run ---------- */
function stopFollowing() { state.follow?.abort(); state.follow = null; clearTimeout(state.poll); }
function follow(id) {
  stopFollowing();
  const abort = state.follow = new AbortController();
  (async () => {
    try {
      const r = await fetch(`${API}/api/agents/runs/${id}/events`, { headers: { Authorization: 'Bearer ' + token }, signal: abort.signal });
      if (!r.ok || !r.body) throw new Error('no stream');
      const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); const parts = buf.split('\n\n'); buf = parts.pop();
        for (const p of parts) { const d = p.split('\n').find(x => x.startsWith('data: ')); if (d && !abort.signal.aborted) paintRun(JSON.parse(d.slice(6))); }
      }
    } catch { /* fall back to asking again below */ }
    if (abort.signal.aborted) return;
    try {
      const run = await api('/api/agents/runs/' + id, { signal: abort.signal });
      paintRun(run);
      if (ACTIVE.includes(run.status)) state.poll = setTimeout(() => follow(id), 2000);
    } catch (e) {
      if (abort.signal.aborted || e.status === 404) return;
      state.poll = setTimeout(() => follow(id), 5000);
    }
  })();
}
function paintRun(run) {
  const before = state.run?.id === run.id ? state.run : null;
  state.run = run;
  const active = ACTIVE.includes(run.status);
  $('#r-icon').innerHTML = icon(run.icon);
  $('#r-name').textContent = run.agentName;
  $('#r-status').textContent = STATUS[run.status] || run.status;
  $('#r-goal').textContent = run.goal;
  $('#r-activity').textContent = run.error || (active ? run.activity : '');
  $('#r-activity').classList.toggle('bad', !!run.error);
  $('#stop').hidden = !active;
  /* Keep the notes a person has opened, open while the list is repainted. */
  const opened = new Set($$('#steps details[open]').map(d => d.dataset.n));
  $('#steps').innerHTML = run.steps.map((s, n) => {
    const notes = s.notes ? `<details data-n="${n}"${opened.has(String(n)) && before ? ' open' : ''}><summary>Notes</summary><div class="md">${render(s.notes)}</div></details>` : '';
    return `<li class="${esc(s.status)}"><span class="dot" aria-hidden="true"></span><span class="step-title">${esc(s.title)}${s.kind === 'search' ? ' <span class="tag">web</span>' : ''}<span class="sr-only"> (${esc(s.status)})</span></span>${notes}</li>`;
  }).join('');
  $('#warnings').innerHTML = run.warnings.map(w => `<li>${esc(w)}</li>`).join('');
  $('#result-card').hidden = !run.result;
  if (run.result && (before?.result !== run.result || !$('#result').firstChild)) {
    $('#result').innerHTML = render(run.result);
    $('#open-nb').hidden = true; $('#save-nb').hidden = false;
  }
  $('#sources-box').hidden = !run.sources.length;
  $('#sources').innerHTML = run.sources.map(s => `<li><span class="tag">${esc(s.label)}</span><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a> <span class="muted small">${esc(s.publisher)}</span></li>`).join('');
  $('#follow-form').hidden = run.status !== 'completed';
  $('#run-actions').hidden = active;
  if (!active && state.watched === run.id) {
    state.watched = '';
    if (run.status !== 'cancelled') void Notify.done({ title: run.status === 'completed' ? `${run.agentName} is done` : `${run.agentName} stopped`, body: run.status === 'completed' ? 'Open Viora to read the result.' : 'Open Viora to see what happened.', url: 'agents.html#/r/' + run.id, tag: 'viora-agent' });
    refresh().catch(() => {});
  }
}
function clearRun() {
  state.run = null;
  for (const id of ['#r-name', '#r-status', '#r-goal', '#r-activity', '#steps', '#warnings', '#result', '#sources', '#r-icon']) $(id).textContent = '';
  for (const id of ['#result-card', '#follow-form', '#run-actions', '#stop', '#open-nb']) $(id).hidden = true;
  $('#follow').value = '';
}
async function openRun(id, seq) {
  const known = state.run?.id === id ? state.run : null;
  clearRun();
  if (known) paintRun(known); else $('#r-status').textContent = 'Loading…';
  const run = await api('/api/agents/runs/' + encodeURIComponent(id));
  if (seq !== state.seq) return;
  paintRun(run);
  if (ACTIVE.includes(run.status)) { state.watched = run.id; follow(run.id); }
}
$('#stop').onclick = once($('#stop'), async () => { paintRun(await api(`/api/agents/runs/${state.run.id}/cancel`, { method: 'POST' })); });
$('#follow-form').onsubmit = once($('#follow-form button'), async () => {
  const goal = $('#follow').value.trim();
  if (goal.length < 4) { notice('Say what you would like changed.'); return; }
  await startRun({ followUpOf: state.run.id, goal });
});
$('#again').onclick = once($('#again'), async () => {
  const r = state.run;
  await startRun(r.followUpOf ? { followUpOf: r.followUpOf, goal: r.goal } : { agentId: r.agentId, goal: r.goal, web: r.web });
});
$('#remove-run').onclick = once($('#remove-run'), async () => {
  if (!(await confirmDelete('Delete this result?'))) return;
  await api('/api/agents/runs/' + state.run.id, { method: 'DELETE' });
  await refresh(); location.hash = '#/history';
});

/* ---------- keeping a result ---------- */
const title = () => state.run.goal.replace(/\s+/g, ' ').trim().slice(0, 80) || 'Agent result';
const document_ = () => {
  const r = state.run;
  const refs = r.sources.length ? `\n\n## Sources\n\n${r.sources.map(s => `- [${s.label}] ${s.publisher}: <${s.url}>`).join('\n')}\n` : '';
  return `${r.result}${refs}`;
};
$('#copy').onclick = once($('#copy'), async () => {
  try { await navigator.clipboard.writeText(document_()); notice('Copied.', true); }
  catch { notice('Copying is blocked here. Select the text and copy it, or use Download.'); }
});
$('#download').onclick = () => {
  const url = URL.createObjectURL(new Blob([document_()], { type: 'text/markdown' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: (title().replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'agent-result') + '.md' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('#save-nb').onclick = once($('#save-nb'), async () => {
  const run = state.run, content = document_(), name = title();
  const { notebooks } = await api('/api/notebooks');
  const book = notebooks.find(n => n.title === 'Agent Results') || await api('/api/notebooks', { method: 'POST', body: { title: 'Agent Results', description: 'Results you saved from Viora Agents.' } });
  const doc = await api(`/api/notebooks/${book.id}/documents`, { method: 'POST', body: { title: name } });
  await api('/api/documents/' + doc.id, { method: 'PUT', body: { content } });
  if (state.run?.id !== run.id) return;
  $('#save-nb').hidden = true; $('#open-nb').hidden = false;
  $('#open-nb').href = `notebooks.html#/n/${book.id}/d/${doc.id}`;
  notice('Saved to your Notebooks.', true);
});

$('#to-study').onclick = () => {
  try { sessionStorage.setItem('viora_study_prefill', document_().slice(0, 20000)); } catch {}
  location.href = 'study.html';
};

/* ---------- pages (#/, #/history, #/a/<agent>, #/r/<run>) ---------- */
function show(view) {
  for (const v of VIEWS) $('#view-' + v).hidden = v !== view;
  $('#tab-home').toggleAttribute('aria-current', view !== 'history');
  $('#tab-history').toggleAttribute('aria-current', view === 'history');
}
async function route() {
  const seq = ++state.seq;
  stopFollowing(); notice(''); setNav(false);
  const [, page = '', id = ''] = location.hash.split('/');
  try {
    if (page === 'r' && id) { show('run'); window.scrollTo(0, 0); await openRun(id, seq); return; }
    if (page === 'a' && id) {
      if (!state.data) await refresh();
      if (seq !== state.seq) return;
      const agent = allAgents().find(a => a.id === id);
      if (agent) { showAgent(agent); show('agent'); window.scrollTo(0, 0); return; }
      location.hash = '#/'; return;
    }
    show(page === 'history' ? 'history' : 'home');
    await refresh();
  } catch (e) { if (seq === state.seq) fail(e); }
}

/* ---------- boot ---------- */
$$('[data-svg]').forEach(e => e.insertAdjacentHTML('afterbegin', ic(e.dataset.svg)));
function setNav(open) { $('#nav').classList.toggle('open', open); $('#scrim').hidden = !open; $('#open-nav').setAttribute('aria-expanded', open); }
$('#open-nav').onclick = () => setNav(true); $('#scrim').onclick = () => setNav(false);
if (!token) $('#gate').hidden = false;
else {
  $('#app').hidden = false;
  window.addEventListener('hashchange', route);
  route();
}

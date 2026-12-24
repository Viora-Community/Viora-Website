const API = 'https://viora-auth-website.onrender.com';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let token = '';
try { token = JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch {}
const STAGES = ['planning', 'searching', 'reading', 'crosschecking', 'writing', 'checking', 'saving'];
const STAGE_LABEL = { planning: 'Planning research', searching: 'Searching the web', reading: 'Reading and analyzing sources', crosschecking: 'Cross-checking information', writing: 'Writing the report', checking: 'Checking citations', saving: 'Saving to Notebooks' };
import { esc, safeUrl } from './md.js';
import { ic } from './assets/x/ic.js';
import * as Notify from './assets/x/notify.js';
let job = null, abort = null, poll = 0, prefillBook = '';

async function api(path, { method = 'GET', body, signal } = {}) {
  const r = await fetch(API + path, { method, signal, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }).catch(e => { if (e.name === 'AbortError') throw e; throw new Error('Can’t reach Viora right now. Check your connection and try again in a moment.'); });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = 'login.html'; throw new Error('signed out'); }
  if (!r.ok) throw Object.assign(new Error(data.error || 'Request failed.'), { status: r.status, code: data.code });
  return data;
}
function notice(msg, ok = false) { const n = $('#notice'); n.textContent = msg || ''; n.hidden = !msg; n.classList.toggle('ok', ok); if (msg) n.scrollIntoView({ block: 'nearest' }); }
const fmt = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/* ---------- tabs ---------- */
function tab(name) {
  $$('.tabs [role=tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
  $$('.tab').forEach(s => { s.hidden = s.id !== 'tab-' + name; });
}
$$('.tabs [role=tab]').forEach(b => b.onclick = () => tab(b.dataset.tab));

/* ---------- plan + start ---------- */
const brief = () => ({ topic: $('#topic').value.trim(), instructions: $('#instructions').value.trim(), structure: $('#structure').value.trim(), sourcePreferences: $('#prefs').value.trim() });

/* A short answer from the chat model (the same flash assistant that titles chats), read from its event stream. */
async function aiText(system, user, maxTokens) {
  const r = await fetch(API + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ assistant: 'flash', web: false, max_tokens: maxTokens, temperature: 0.3, context: { instructions: system }, messages: [{ role: 'user', content: user }] }), signal: AbortSignal.timeout(30000) });
  if (r.status === 401) { location.href = 'login.html'; throw new Error('signed out'); }
  if (!r.ok || !r.body) throw new Error('The writing helper is busy right now.');
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', out = '', done = false;
  const line = l => { if (!l.startsWith('data:')) return; const d = l.slice(5).trim(); if (d === '[DONE]') { done = true; return; } try { out += JSON.parse(d).choices?.[0]?.delta?.content || ''; } catch {} };
  while (!done) { const x = await rd.read(); if (x.done) break; const parts = (buf + dec.decode(x.value, { stream: true })).split(/\r?\n/); buf = parts.pop(); parts.forEach(line); }
  buf.split(/\r?\n/).forEach(line);
  return out.trim();
}
const DRAFT_RULES = 'You help someone set up a web research task about ANY subject (science, health, money, history, products, news, tech, daily life, decisions). Reply with ONLY a JSON object, no markdown, with these string keys: "instructions" (2 to 4 plain sentences telling a careful research analyst exactly what to find out, what to compare, what time period or place matters, and to note disagreement or missing evidence), "structure" (a short comma-separated list of report sections that fit this subject, such as a summary, key findings, then a comparison or timeline only if it helps), "sourcePreferences" (one short sentence naming the most reliable kinds of sources for this subject). Do not invent facts, names or numbers. Do not answer the question yourself.';
/* Fill the optional boxes from the question. Only empty boxes are written, unless the person asked to rewrite them. */
async function draftInstructions(force = false) {
  const topic = $('#topic').value.trim(); if (!topic) return false;
  const box = { instructions: $('#instructions'), structure: $('#structure'), sourcePreferences: $('#prefs') };
  if (!force && Object.values(box).every(b => b.value.trim())) return true;
  const raw = await aiText(DRAFT_RULES, 'Research question: ' + topic, 600);
  const a = raw.indexOf('{'), z = raw.lastIndexOf('}'); let j = null;
  if (a >= 0 && z > a) { try { j = JSON.parse(raw.slice(a, z + 1)); } catch {} }
  if (!j) throw new Error('Could not write the instructions.');
  for (const [k, b] of Object.entries(box)) { const v = String(j[k] || '').replace(/\s+/g, ' ').trim().slice(0, +b.maxLength || 1500); if (v && (force || !b.value.trim())) b.value = v; }
  return true;
}
const needTopic = () => { if (brief().topic.length < 6) { notice('Type your question first, a few words is enough.'); $('#topic').focus(); return false; } return true; };
const busy = on => { for (const id of ['#start-now', '#make-plan', '#gen-instr', '#start']) $(id).disabled = on; };
/* Never block on the helper: if the instructions cannot be written, the plan is made from the question alone. */
async function ensureBrief(say) {
  try { say('Writing the instructions…'); await draftInstructions(false); } catch {}
}
/* A busy or slow AI provider (HTTP 502) is retried once before the person sees an error. */
async function makePlan() {
  for (let attempt = 0; ; attempt++) {
    try { return (await api('/api/research/plan', { method: 'POST', body: brief() })).plan; }
    catch (e) { if (e.status !== 502 || attempt) throw e; $('#plan-status').textContent = 'The AI is slow right now, trying again…'; }
  }
}
async function startJob(plan) {
  const urls = $('#manual-urls').value.split('\n').map(s => s.trim()).filter(Boolean);
  job = await api('/api/research/jobs', { method: 'POST', body: { ...brief(), plan, manualUrls: urls, bookId: $('#book').value || undefined, requestId: crypto.randomUUID() } });
  localStorage.setItem('viora_research_job', job.id); $('#plan-status').textContent = ''; showJob(); follow(job.id);
}
$('#gen-instr').onclick = async () => {
  notice(''); if (!needTopic()) return; busy(true); $('#plan-status').textContent = 'Writing the instructions…';
  try { await draftInstructions(true); $('#more').open = true; $('#plan-status').textContent = 'Written. Change anything you like.'; }
  catch (e) { $('#plan-status').textContent = ''; notice(e.message); }
  busy(false);
};
/* One click: write the instructions, plan, and start. */
$('#start-now').onclick = async () => {
  Notify.askOnce(); notice(''); if (!needTopic()) return; busy(true); const say = t => { $('#plan-status').textContent = t; };
  try { await ensureBrief(say); say('Planning the research…'); const plan = await makePlan(); $('#plan').value = plan; say('Starting…'); await startJob(plan); }
  catch (e) { say(''); notice(e.message); }
  busy(false);
};
/* Or look at the plan first and edit it. */
$('#make-plan').onclick = async () => {
  notice(''); if (!needTopic()) return; busy(true); const say = t => { $('#plan-status').textContent = t; };
  try { await ensureBrief(say); say('Planning the research…'); $('#plan').value = await makePlan(); $('#plan-box').hidden = false; say('Review the plan, change it if you like, then approve.'); $('#plan-box').scrollIntoView({ block: 'nearest' }); }
  catch (e) { say(''); notice(e.message); }
  busy(false);
};
$('#start').onclick = async () => {
  notice(''); const plan = $('#plan').value.trim();
  if (!plan) return notice('Add a plan first, or press Research this.');
  busy(true);
  try { await startJob(plan); } catch (e) { notice(e.message); }
  busy(false);
};
$('#cancel').onclick = async () => { if (job) { try { showJob(await api(`/api/research/jobs/${job.id}/cancel`, { method: 'POST' })); } catch (e) { notice(e.message); } } };
$('#retry').onclick = async () => { try { job = await api(`/api/research/jobs/${job.id}/retry`, { method: 'POST' }); showJob(); follow(job.id); } catch (e) { notice(e.message); } };
$('#new-research').onclick = () => { $('#progress').hidden = true; $('#editor').hidden = false; localStorage.removeItem('viora_research_job'); };

/* ---------- live progress: SSE over fetch (so the auth header is sent), falling back to polling ---------- */
function follow(id) {
  abort?.abort(); clearTimeout(poll); abort = new AbortController();
  (async () => {
    try {
      const r = await fetch(`${API}/api/research/jobs/${id}/events`, { headers: { Authorization: 'Bearer ' + token }, signal: abort.signal });
      if (!r.ok || !r.body) throw new Error('no stream');
      const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
      for (;;) {
        const { value, done } = await reader.read(); if (done) break;
        buf += dec.decode(value, { stream: true }); const parts = buf.split('\n\n'); buf = parts.pop();
        for (const p of parts) { const d = p.split('\n').find(x => x.startsWith('data: ')); if (d) showJob(JSON.parse(d.slice(6))); }
      }
    } catch (e) { if (abort.signal.aborted) return; }
    if (abort.signal.aborted) return;
    try { const j = await api('/api/research/jobs/' + id); showJob(j); if (['queued', 'running'].includes(j.status)) poll = setTimeout(() => follow(id), 3000); } catch { poll = setTimeout(() => follow(id), 6000); }
  })();
}
setInterval(() => { if (job && job.status === 'running' && job.startedAt) { $('#elapsed').textContent = fmt(Math.max(0, Math.round((Date.now() - Date.parse(job.startedAt)) / 1000))); } }, 1000);

function showJob(j) {
  if (j) job = j; if (!job) return;
  $('#editor').hidden = true; $('#progress').hidden = false;
  const p = job.progress || {}, active = ['queued', 'running'].includes(job.status);
  $('#stage').textContent = job.status === 'completed' ? 'Research complete' : job.status === 'cancelled' ? 'Research cancelled' : job.status === 'failed' ? 'Research stopped' : job.status === 'interrupted' ? 'Research interrupted' : job.stageLabel || 'Starting';
  $('#activity').textContent = job.error || job.activity || '';
  const pct = Math.round(p.percent || 0);
  $('#bar-fill').style.width = pct + '%'; $('.bar').setAttribute('aria-valuenow', pct);
  $('#pct').textContent = '~' + pct + '%'; $('#elapsed').textContent = fmt(p.elapsedSeconds || 0);
  $('#eta').textContent = p.estimateSeconds ? ` · roughly ${fmt(p.estimateSeconds)} remaining` : '';
  $('#s-found').textContent = p.sourcesDiscovered || 0; $('#s-read').textContent = p.sourcesAnalyzed || 0; $('#s-q').textContent = `${p.questionsCompleted || 0}/${p.questionsTotal || 0}`;
  const idx = job.status === 'completed' ? STAGES.length : Math.max(0, STAGES.indexOf(job.stage));
  $('#stages').innerHTML = STAGES.map((s, n) => `<li class="${n < idx ? 'done' : n === idx && active ? 'now' : ''}">${STAGE_LABEL[s]}</li>`).join('');
  $('#warnings').innerHTML = (job.warnings || []).slice(-5).map(w => `<li>${esc(w)}</li>`).join('');
  $('#cancel').hidden = !active; $('#job-actions').hidden = active;
  $('#retry').hidden = !job.canRetry; $('#open-report').hidden = !job.documentId;
  $('#open-report').href = job.documentId ? `notebooks.html#/n/${job.bookId}/d/${job.documentId}` : '#';
  renderSources(job.sources || [], $('#source-list'), active);
  $('#src-count').textContent = (job.sources || []).filter(s => !s.removed).length;
  if (!active) localStorage.removeItem('viora_research_job');
  /* tell the person when a job they watched start has ended, but only if they are away (never for an old job opened later) */
  if (active) showJob.live = job.id;
  else if (showJob.live === job.id && showJob.told !== job.id) {
    showJob.told = job.id;
    const ok = job.status === 'completed';
    if (ok || job.status === 'failed' || job.status === 'interrupted') void Notify.done({ title: ok ? 'Your research is ready' : 'Your research stopped', body: ok ? 'Open Viora to read the report.' : 'Open Viora to see what happened or retry.', tag: 'viora-research', url: ok && job.documentId ? `notebooks.html#/n/${job.bookId}/d/${job.documentId}` : 'research.html' });
  }
  if (job.status === 'completed' && job.documentId && !showJob.done) { showJob.done = job.id; notice('Report saved to your Notebooks.', true); }
}
function renderSources(list, el, canEdit, onRemove) {
  const items = list.filter(s => !s.removed);
  el.innerHTML = items.length ? items.map(s => `<div class="src"><b>${esc(s.title)}</b><div class="muted small">${esc(s.publisher)}${s.publishedAt ? ' · ' + esc(s.publishedAt) : ''}${s.accessedAt ? ' · accessed ' + esc(s.accessedAt.slice(0, 10)) : ''}</div>
    <a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a>
    ${s.relevance ? `<p class="small">${esc(s.relevance)}</p>` : ''}
    <div><span class="tag ${s.analyzed ? 'ok' : s.status === 'pending' ? '' : 'bad'}">${s.analyzed ? 'Analyzed' : s.status === 'pending' ? 'Pending' : 'Not analyzed'}</span>${s.label ? `<span class="tag">${esc(s.label)}</span>` : ''}${(s.usedIn || []).length ? `<span class="small muted">Used in: ${esc(s.usedIn.join(', '))}</span>` : ''}</div>
    ${s.limitation ? `<p class="small muted">${esc(s.limitation)}</p>` : ''}
    ${canEdit ? `<button class="btn ghost" data-remove="${esc(s.id)}">Remove</button>` : ''}</div>`).join('') : '<p class="muted">No sources yet.</p>';
  el.querySelectorAll('[data-remove]').forEach(b => b.onclick = () => onRemove ? onRemove(b.dataset.remove) : editSource({ action: 'remove', sourceId: b.dataset.remove }));
}
async function editSource(body) { if (!job) return notice('Start a research job first.'); try { showJob(await api(`/api/research/jobs/${job.id}/sources`, { method: 'POST', body })); notice(''); } catch (e) { notice(e.message); } }
$('#add-source').onsubmit = async e => { e.preventDefault(); const u = $('#new-url').value.trim(); if (u) { await editSource({ action: 'add', url: u }); $('#new-url').value = ''; } };

/* ---------- notebook picker and "continue research" prefill ---------- */
async function loadBooks() {
  try { const { notebooks } = await api('/api/notebooks'); $('#book').innerHTML = '<option value="">Research Reports (default)</option>' + notebooks.filter(n => n.system !== 'research').map(n => `<option value="${esc(n.id)}">${esc(n.title)}</option>`).join(''); } catch {}
}
try {
  const p = JSON.parse(sessionStorage.getItem('viora_research_prefill') || 'null'); sessionStorage.removeItem('viora_research_prefill');
  if (p) { $('#topic').value = p.topic || ''; $('#instructions').value = p.instructions || ''; $('#structure').value = p.structure || ''; $('#prefs').value = p.sourcePreferences || ''; prefillBook = p.bookId || ''; }
} catch {}

/* ---------- boot ---------- */
(async () => {
  $$('[data-svg]').forEach(e => e.insertAdjacentHTML('afterbegin', ic(e.dataset.svg)));
  $$('[data-book]').forEach(e => e.insertAdjacentHTML('afterbegin', ic('notebooks')));
  const setNav = open => { $('#nav').classList.toggle('open', open); $('#scrim').hidden = !open; $('#open-nav').setAttribute('aria-expanded', open); };
  $('#open-nav').onclick = () => setNav(true); $('#scrim').onclick = () => setNav(false);
  if (!token) { $('#gate').hidden = false; return; }
  $('#app').hidden = false;
  await loadBooks(); if (prefillBook && [...$('#book').options].some(o => o.value === prefillBook)) $('#book').value = prefillBook;
  if ($('#topic').value) notice('Prompt loaded. Generate a plan to continue researching; your saved report stays unchanged.', true);
  try {
    const id = localStorage.getItem('viora_research_job');
    const { jobs } = await api('/api/research/jobs');
    const live = jobs.find(j => ['queued', 'running'].includes(j.status)) || (id && jobs.find(j => j.id === id));
    if (live) { job = await api('/api/research/jobs/' + live.id); showJob(); if (['queued', 'running'].includes(job.status)) follow(job.id); }
  } catch (e) { if (e.message !== 'signed out') notice(e.message); }
})();

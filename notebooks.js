import { ic } from './assets/x/ic.js';
import { esc, safeUrl, render } from './md.js';
import { initSlash } from './slash.js';
const API = 'https://viora-auth-website.onrender.com';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let token = '';
try { token = JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch {}
const state = { book: null, doc: null, docs: [], mode: 'read', saveTimer: 0, dirty: false, menu: null, loadSeq: 0 };

async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(API + path, { method, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }).catch(e => { if (e.name === 'AbortError') throw e; throw new Error('Can’t reach Viora right now. Check your connection and try again in a moment.'); });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = 'login.html'; throw new Error('signed out'); }
  if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: r.status, code: data.code });
  return data;
}
let toastTimer;
function toast(msg, ok = false) { const t = $('#toast'); t.textContent = msg; t.hidden = !msg; t.classList.toggle('ok', ok); clearTimeout(toastTimer); if (msg) toastTimer = setTimeout(() => { t.hidden = true; }, 6000); }
function ago(iso) {
  const t = Date.parse(iso); if (!Number.isFinite(t)) return '';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return m + ' min ago'; if (m < 1440) return Math.round(m / 60) + ' h ago';
  if (m < 10080) return Math.round(m / 1440) + ' d ago'; return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/* ---------- dialogs (rename, create, confirm) ---------- */
function ask({ title, text = '', fields = [], ok = 'OK', danger = false }) {
  const dlg = $('#dlg');
  $('#dlg-title').textContent = title; $('#dlg-text').textContent = text;
  $('#dlg-fields').innerHTML = fields.map(f => `<label for="f-${f.name}">${esc(f.label)}</label>${f.long ? `<textarea id="f-${f.name}" maxlength="${f.max || 400}" rows="3">${esc(f.value || '')}</textarea>` : f.options ? `<select id="f-${f.name}">${f.options.map(o => `<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('')}</select>` : `<input id="f-${f.name}" maxlength="${f.max || 120}" value="${esc(f.value || '')}" ${f.required ? 'required' : ''}>`}`).join('');
  const b = $('#dlg-ok'); b.textContent = ok; b.classList.toggle('danger-fill', danger); b.classList.toggle('primary', !danger);
  return new Promise(resolve => {
    const done = v => { dlg.close(); cleanup(); resolve(v); };
    const onOk = e => { e.preventDefault(); const out = {}; for (const f of fields) { out[f.name] = $('#f-' + f.name).value.trim(); if (f.required && !out[f.name]) { $('#f-' + f.name).focus(); return; } } done(out); };
    const onCancel = () => done(null), onClose = () => { cleanup(); resolve(null); };
    const cleanup = () => { b.removeEventListener('click', onOk); $('#dlg-cancel').removeEventListener('click', onCancel); dlg.removeEventListener('cancel', onCancel); dlg.removeEventListener('close', onClose); };
    b.addEventListener('click', onOk); $('#dlg-cancel').addEventListener('click', onCancel); dlg.addEventListener('cancel', onCancel); dlg.addEventListener('close', onClose, { once: true });
    dlg.showModal(); (fields.length ? $('#f-' + fields[0].name) : $('#dlg-cancel')).focus();
  });
}

/* ---------- routing: #/  |  #/n/<book>  |  #/n/<book>/d/<doc> ---------- */
const route = () => { const m = location.hash.match(/^#\/n\/([a-f0-9-]{36})(?:\/d\/([a-f0-9-]{36}))?/i); return m ? { book: m[1], doc: m[2] || '' } : { book: '', doc: '' }; };
async function go() {
  if (state.dirty) await flush();
  const r = route();
  $('#nav').classList.remove('open'); $('#scrim').hidden = true;
  if (!r.book) { state.book = null; state.doc = null; $('#workspace').hidden = true; $('#library').hidden = false; document.title = 'Notebooks — Viora'; return loadLibrary(); }
  $('#library').hidden = true; $('#workspace').hidden = false;
  await openBook(r.book, r.doc);
}
addEventListener('hashchange', go);

/* ---------- library ---------- */
const coverIcon = ic('notebooks');
function bookCard(b, i) {
  return `<article class="book" style="animation-delay:${Math.min(i, 8) * 40}ms" data-id="${esc(b.id)}">
    <div class="cover-art cv${b.cover % 6}"><span class="wm" aria-hidden="true">${coverIcon}</span>${b.pinned ? '<span class="pin" title="Favorite" aria-label="Favorite">★</span>' : ''}<h3>${esc(b.title)}</h3></div>
    <div class="book-body"><p>${esc(b.description || b.preview || 'No documents yet. Open it to add one.')}</p>
      <div class="book-meta"><span>${b.documentCount} ${b.documentCount === 1 ? 'document' : 'documents'}</span><span>Edited ${esc(ago(b.lastEdited))}</span></div></div>
    <button class="open-hit" data-open="${esc(b.id)}" aria-label="Open notebook ${esc(b.title)}"></button>
    <button class="menu-btn" data-menu="${esc(b.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="Actions for ${esc(b.title)}">⋯</button>
  </article>`;
}
let libSeq = 0;
async function loadLibrary() {
  const q = $('#lib-search').value.trim(), seq = ++libSeq, body = $('#lib-body');
  body.innerHTML = '<div class="grid"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
  let data;
  try {
    data = await api('/api/notebooks' + (q ? '?q=' + encodeURIComponent(q) : ''));
    if (!Array.isArray(data?.notebooks)) throw new Error('Viora sent an incomplete reply. Please try again.');
  }
  catch (e) { if (seq === libSeq) body.innerHTML = `<div class="empty"><h2>Could not load your notebooks</h2><p class="muted">${esc(e.message)}</p><button class="btn" id="retry">Try again</button></div>`; $('#retry')?.addEventListener('click', loadLibrary); return; }
  if (seq !== libSeq) return;
  state.books = data.notebooks;
  if (!data.notebooks.length && !q) { body.innerHTML = `<div class="empty"><span class="bk-badge">${coverIcon}</span><h2>Start your first notebook</h2><p class="muted">Notebooks hold your research reports, notes and ideas. Finished Deep Research reports are filed here automatically.</p><div><button class="btn primary" id="empty-new">＋ New Notebook</button> <a class="btn" href="research.html">Start Deep Research</a></div></div>`; $('#empty-new').onclick = newBook; return; }
  let html = '';
  if (q) {
    html += `<h2 class="sec-title">${data.notebooks.length} ${data.notebooks.length === 1 ? 'notebook' : 'notebooks'}</h2>`;
    html += data.notebooks.length ? `<div class="grid">${data.notebooks.map(bookCard).join('')}</div>` : '<p class="muted">No notebook matches.</p>';
    html += `<h2 class="sec-title">Documents</h2>` + (data.documents.length ? data.documents.map(d => `<button class="hit" data-doc="${esc(d.id)}" data-book="${esc(d.bookId)}"><b>${esc(d.title)}</b><br><small>in ${esc(d.bookTitle)} · ${esc(ago(d.updatedAt))}</small></button>`).join('') : '<p class="muted">No document matches.</p>');
  } else {
    if (data.recent.length) html += `<h2 class="sec-title">Recently opened</h2><div class="recent">${data.recent.map(d => `<button class="rcard" data-doc="${esc(d.id)}" data-book="${esc(d.bookId)}"><b>${esc(d.title)}</b><small>${esc(d.bookTitle)} · ${esc(ago(d.lastOpenedAt || d.updatedAt))}</small></button>`).join('')}</div>`;
    const pinned = data.notebooks.filter(b => b.pinned), rest = data.notebooks.filter(b => !b.pinned);
    if (pinned.length) html += `<h2 class="sec-title">Favorites</h2><div class="grid">${pinned.map(bookCard).join('')}</div>`;
    html += `<h2 class="sec-title">${pinned.length ? 'All notebooks' : 'Your notebooks'}</h2><div class="grid">${rest.map((b, i) => bookCard(b, i)).join('') || '<p class="muted">Everything is in Favorites.</p>'}</div>`;
  }
  body.innerHTML = html;
  $$('[data-open]').forEach(b => b.onclick = () => { location.hash = `#/n/${b.dataset.open}`; });
  $$('[data-doc]').forEach(b => b.onclick = () => { location.hash = `#/n/${b.dataset.book}/d/${b.dataset.doc}`; });
  $$('[data-menu]').forEach(b => b.onclick = e => { e.stopPropagation(); bookMenu(b); });
}
let st; $('#lib-search').oninput = () => { clearTimeout(st); st = setTimeout(loadLibrary, 300); };
async function newBook() {
  const v = await ask({ title: 'New notebook', fields: [{ name: 'title', label: 'Title', required: true }, { name: 'description', label: 'Description (optional)', long: true }], ok: 'Create notebook' });
  if (!v) return;
  try { const b = await api('/api/notebooks', { method: 'POST', body: v }); location.hash = `#/n/${b.id}`; } catch (e) { toast(e.message); }
}
$('#new-book').onclick = newBook;

function closeMenu() { state.menu?.remove(); state.menu?.__btn?.setAttribute('aria-expanded', 'false'); state.menu = null; }
document.addEventListener('click', closeMenu); document.addEventListener('keydown', e => { if (e.key === 'Escape') { const b = state.menu?.__btn; closeMenu(); b?.focus(); } });
function bookMenu(btn) {
  const had = state.menu?.__btn === btn; closeMenu(); if (had) return;
  const b = state.books.find(x => x.id === btn.dataset.menu); if (!b) return;
  const m = document.createElement('div'); m.className = 'menu'; m.setAttribute('role', 'menu'); m.__btn = btn;
  m.innerHTML = `<button role="menuitem" data-a="open">Open</button><button role="menuitem" data-a="rename">Rename or edit description</button><button role="menuitem" data-a="pin">${b.pinned ? 'Remove from favorites' : 'Add to favorites'}</button><button role="menuitem" class="danger" data-a="delete">Delete notebook</button>`;
  btn.parentElement.append(m); btn.setAttribute('aria-expanded', 'true'); state.menu = m; m.querySelector('button').focus();
  m.onclick = async e => {
    e.stopPropagation(); const a = e.target.dataset.a; if (!a) return; closeMenu();
    if (a === 'open') location.hash = `#/n/${b.id}`;
    if (a === 'pin') { try { await api('/api/notebooks/' + b.id, { method: 'PUT', body: { pinned: !b.pinned } }); loadLibrary(); } catch (err) { toast(err.message); } }
    if (a === 'rename') { const v = await ask({ title: 'Rename notebook', fields: [{ name: 'title', label: 'Title', value: b.title, required: true }, { name: 'description', label: 'Description', value: b.description, long: true }], ok: 'Save' }); if (v) try { await api('/api/notebooks/' + b.id, { method: 'PUT', body: v }); loadLibrary(); } catch (err) { toast(err.message); } }
    if (a === 'delete') await deleteBook(b, true);
  };
}
async function deleteBook(b, refresh) {
  const v = await ask({ title: 'Delete this notebook?', text: `“${b.title}” and its ${b.documentCount ?? 'all'} document(s) will be permanently deleted. This cannot be undone.`, ok: 'Delete permanently', danger: true });
  if (!v) return;
  try { await api('/api/notebooks/' + b.id, { method: 'DELETE' }); toast('Notebook deleted.', true); if (refresh) loadLibrary(); else location.hash = '#/'; } catch (e) { toast(e.message); }
}

/* ---------- notebook workspace ---------- */
async function openBook(bookId, docId) {
  const seq = ++state.loadSeq;
  try {
    const q = $('#doc-search').value.trim();
    const b = await api(`/api/notebooks/${bookId}` + (q ? '?q=' + encodeURIComponent(q) : ''));
    if (seq !== state.loadSeq) return;
    state.book = b; state.docs = b.documents;
    $('#book-title').value = b.title; $('#book-desc').value = b.description; document.title = b.title + ' — Notebooks';
    const pinned = $('#book-pin'); pinned.setAttribute('aria-pressed', b.pinned); pinned.textContent = (b.pinned ? '★' : '☆') + ' Favorite';
    drawDocList();
    if (docId) await openDoc(docId, seq); else if (!state.doc || state.doc.bookId !== bookId) { state.doc = null; showEmpty(b); }
  } catch (e) { if (e.status === 404) { toast('That notebook no longer exists.'); location.hash = '#/'; } else toast(e.message); }
}
function showEmpty(b) {
  $('#doc').hidden = true; $('#src-panel').hidden = true; const el = $('#doc-empty'); el.hidden = false;
  el.innerHTML = b.documentCount ? `<span class="bk-badge">${coverIcon}</span><h2>Choose a document</h2><p class="muted">Pick one from the list, or create a new one.</p>` : `<span class="bk-badge">${coverIcon}</span><h2>This notebook is empty</h2><p class="muted">Create a document, or run Deep Research and save the report here.</p><div><button class="btn primary" id="empty-doc">＋ New document</button> <a class="btn" href="research.html">Start Deep Research</a></div>`;
  $('#empty-doc')?.addEventListener('click', newDoc);
}
const sortKey = () => { try { return localStorage.getItem('viora_nb_sort') || 'recent'; } catch { return 'recent'; } };
const sortedDocs = () => { const k = sortKey(), list = [...state.docs]; if (k === 'title') list.sort((a, b) => String(a.title).localeCompare(String(b.title), undefined, { sensitivity: 'base' })); else if (k === 'fav') list.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0)); return list; };
$('#doc-sort').value = sortKey();
$('#doc-sort').onchange = e => { try { localStorage.setItem('viora_nb_sort', e.target.value); } catch {} drawDocList(); };
function drawDocList() {
  const l = $('#doc-list');
  l.innerHTML = state.docs.length ? sortedDocs().map(d => `<li><button data-d="${esc(d.id)}" ${state.doc?.id === d.id ? 'aria-current="true"' : ''}><b>${d.pinned ? '★ ' : ''}${esc(d.title)}</b><small>${d.kind === 'research' ? 'Research report' : 'Note'} · ${esc(ago(d.updatedAt))}</small></button></li>`).join('') : '<li class="muted small" style="padding:8px">No documents found.</li>';
  $$('#doc-list [data-d]').forEach(b => b.onclick = () => { $('#doc-nav').classList.remove('open'); $('#toggle-docs').setAttribute('aria-expanded', 'false'); location.hash = `#/n/${state.book.id}/d/${b.dataset.d}`; });
}
let dst; $('#doc-search').oninput = () => { clearTimeout(dst); dst = setTimeout(() => state.book && openBook(state.book.id, state.doc?.id || ''), 300); };
$('#toggle-docs').onclick = e => { const open = $('#doc-nav').classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', open); };

async function openDoc(id, seq) {
  let d;
  try { d = await api('/api/documents/' + id); } catch (e) { toast(e.status === 404 ? 'That document no longer exists.' : e.message); if (state.book) { state.doc = null; showEmpty(state.book); } return; }
  if (seq && seq !== state.loadSeq) return;
  state.doc = d; $('#doc-empty').hidden = true; $('#doc').hidden = false; drawDocList();
  const research = !!d.prompt;
  $('#doc-title').value = d.title; fit(); $('#cover-kind').textContent = research ? 'Research report' : 'Document';
  $('#status').textContent = research ? (d.userEdited ? 'Completed · edited' : 'Research complete') : 'Draft'; $('#status').className = 'chip ' + (research ? 'ok' : 'draft');
  const n = (d.sources || []).filter(s => s.analyzed && !s.removed).length;
  $('#cover-meta').innerHTML = `<span>In ${esc(d.bookTitle)}</span><span>Created ${esc(new Date(d.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' }))}</span><span>Last edited ${esc(ago(d.updatedAt))}</span>${research ? `<span>${n} ${n === 1 ? "source" : "sources"} analyzed</span>` : ''}<span id="wc"></span>`;
  $('#editor-text').value = d.content; updateStats(); setMode(research ? 'read' : (d.content.trim().replace(/^#.*$/m, '').trim() ? 'read' : 'edit'));
  $('#doc-pin').setAttribute('aria-pressed', !!d.pinned); $('#doc-pin').textContent = (d.pinned ? '★' : '☆') + ' Favorite';
  $('#doc-continue').hidden = !research;
  $('#prompt-box').hidden = !research; $('#prompt-text').textContent = 'Research prompt\n' + [d.prompt?.topic, d.prompt?.instructions].filter(Boolean).join('\n\n'); $('#plan-text').textContent = 'Approved plan\n' + (d.plan || '');
  drawSources(); setSave('Saved'); fit(); scrollTo({ top: 0 });
}
function drawSources() {
  const d = state.doc, list = (d.sources || []).filter(s => !s.removed), panel = $('#src-panel');
  panel.hidden = !list.length; if (!list.length) return;
  $('#src-count').textContent = list.length;
  $('#src-list').innerHTML = list.map(s => `<div class="src"><b>${esc(s.title)}</b><span class="muted">${esc(s.publisher)}${s.publishedAt ? ' · ' + esc(s.publishedAt) : ''}${s.accessedAt ? ' · accessed ' + esc(s.accessedAt.slice(0, 10)) : ''}</span><br><a href="${esc(safeUrl(s.url))}" target="_blank" rel="noopener noreferrer">${esc(s.url)}</a>
    ${s.relevance ? `<p class="muted">${esc(s.relevance)}</p>` : ''}<div><span class="tag ${s.analyzed ? 'ok' : 'bad'}">${s.analyzed ? 'Analyzed' : 'Not analyzed'}</span>${s.label ? `<span class="tag">${esc(s.label)}</span>` : ''}</div>
    ${(s.usedIn || []).length ? `<p class="muted">Used in: ${esc(s.usedIn.join(', '))}</p>` : ''}${s.limitation ? `<p class="muted">${esc(s.limitation)}</p>` : ''}<button class="btn ghost" data-rm="${esc(s.id)}">Exclude from future research</button></div>`).join('');
  $$('#src-list [data-rm]').forEach(b => b.onclick = async () => { try { const r = await api(`/api/documents/${d.id}/sources/${b.dataset.rm}`, { method: 'DELETE' }); d.sources.find(s => s.id === b.dataset.rm).removed = true; drawSources(); toast(r.note, true); } catch (e) { toast(e.message); } });
}
function updateStats() {
  const el = $('#wc'); if (!el) return;
  const words = ($('#editor-text').value.replace(/[#*_`>|\[\]()-]+/g, ' ').match(/\S+/g) || []).length;
  el.textContent = words.toLocaleString() + (words === 1 ? ' word' : ' words') + (words >= 200 ? ' · ' + Math.max(1, Math.round(words / 220)) + ' min read' : '');
}
function buildOutline() {
  const heads = $$('#reader h2, #reader h3'), box = $('#outline');
  heads.forEach((h, i) => { h.id = 'sec-' + i; });
  box.hidden = $('#reader').hidden || heads.length < 3;
  $('#outline-list').innerHTML = heads.map(h => `<li class="${h.tagName === 'H3' ? 'l3' : ''}"><a href="#sec-${h.id.slice(4)}" data-sec="${esc(h.id)}">${esc(h.textContent)}</a></li>`).join('');
  $$('#outline-list [data-sec]').forEach(a => a.onclick = e => { e.preventDefault(); document.getElementById(a.dataset.sec)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); });
}
function setMode(m) {
  state.mode = m; const edit = m === 'edit';
  $('#mode-read').setAttribute('aria-pressed', !edit); $('#mode-edit').setAttribute('aria-pressed', edit);
  $('#reader').hidden = edit; $('#editor-text').hidden = !edit; $('#fmt-bar').hidden = !edit; $('#undo').hidden = $('#redo').hidden = !edit;
  if (!edit) $('#reader').innerHTML = render($('#editor-text').value) || '<p class="muted">This document is empty. Switch to Edit to start writing.</p>';
  buildOutline();
}
$('#mode-read').onclick = () => setMode('read'); $('#mode-edit').onclick = () => { setMode('edit'); $('#editor-text').focus(); };
$('#undo').onclick = () => { $('#editor-text').focus(); document.execCommand('undo'); }; $('#redo').onclick = () => { $('#editor-text').focus(); document.execCommand('redo'); };

/* auto-save: debounced, with visible status and conflict detection */
function setSave(t) { const el = $('#save-state'); if (el.textContent !== t) el.textContent = t; }
const fields = () => ({ content: $('#editor-text').value, title: $('#doc-title').value.trim() || state.doc.title });
function queue() { updateStats(); state.dirty = true; setSave('Unsaved changes…'); clearTimeout(state.saveTimer); state.saveTimer = setTimeout(flush, 700); }
/* One save at a time (a second PUT with a stale updatedAt would look like a conflict). Edits made while saving are saved right after. */
async function flush() {
  clearTimeout(state.saveTimer); if (!state.doc || !state.dirty) return;
  if (state.saving) return state.saving.then(() => state.dirty && flush());
  const d = state.doc, f = fields(); state.dirty = false; setSave('Saving…');
  state.saving = (async () => {
    try { const r = await api('/api/documents/' + d.id, { method: 'PUT', body: { ...f, expectedUpdatedAt: d.updatedAt } }); d.updatedAt = r.updatedAt; d.title = r.title; d.content = f.content; if (!state.dirty) setSave('Saved'); const row = state.docs.find(x => x.id === d.id); if (row && row.title !== r.title) { row.title = r.title; drawDocList(); } }
    catch (e) { state.dirty = true; if (e.code === 'edit_conflict') { state.dirty = false; setSave('Not saved: changed in another window — reload'); toast(e.message); } else { setSave('Not saved — retrying…'); state.saveTimer = setTimeout(flush, 3000); } }
  })();
  await state.saving; state.saving = null;
}
const fit = () => { const t = $('#doc-title'); t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };
$('#editor-text').oninput = queue; $('#editor-text').addEventListener('blur', () => flush()); $('#doc-title').oninput = () => { fit(); queue(); }; $('#doc-title').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } };
addEventListener('resize', () => { if (!$('#doc').hidden) fit(); });
addEventListener('beforeunload', e => { if (state.dirty) { e.preventDefault(); e.returnValue = ''; } });
document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });

/* ---------- "/" menu and Write-with-Viora actions ---------- */
async function stream(system, user, signal, onDelta) {
  const r = await fetch(API + '/api/chat', { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({ assistant: 'flash', web: false, max_tokens: 1800, temperature: 0.5, context: { instructions: system }, messages: [{ role: 'user', content: user }] }) });
  if (r.status === 401) { location.href = 'login.html'; throw new Error('signed out'); }
  if (!r.ok || !r.body) throw new Error(r.status === 402 ? 'Not enough credits for that.' : 'Viora is busy right now. Try again in a moment.');
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '', done = false;
  const line = l => { if (!l.startsWith('data:')) return; const x = l.slice(5).trim(); if (x === '[DONE]') { done = true; return; } try { const t = JSON.parse(x).choices?.[0]?.delta?.content; if (t) onDelta(t); } catch {} };
  while (!done) { const c = await rd.read(); if (c.done) break; const parts = (buf + dec.decode(c.value, { stream: true })).split(/\r?\n/); buf = parts.pop(); parts.forEach(line); }
  buf.split(/\r?\n/).forEach(line);
}
const slash = initSlash($('#editor-text'), {
  stream, notify: m => toast(m), onChange: queue,
  askPrompt: async () => (await ask({ title: 'Write with Viora', text: 'Say what you want written. Viora adds it where your cursor is.', fields: [{ name: 'p', label: 'What should Viora write?', long: true, required: true, max: 1000 }], ok: 'Write' }))?.p || ''
});
$('#ask-viora').onclick = () => { setMode('edit'); const t = $('#editor-text'); t.focus(); t.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true, cancelable: true })); };

async function newDoc() {
  const v = await ask({ title: 'New document', fields: [{ name: 'title', label: 'Title', required: true }], ok: 'Create document' });
  if (!v) return;
  try { const d = await api(`/api/notebooks/${state.book.id}/documents`, { method: 'POST', body: v }); location.hash = `#/n/${state.book.id}/d/${d.id}`; } catch (e) { toast(e.message); }
}
$('#new-doc').onclick = newDoc;
$('#back').onclick = () => { location.hash = '#/'; };
$('#book-title').onchange = async () => { const t = $('#book-title').value.trim(); if (!t) { $('#book-title').value = state.book.title; return; } try { await api('/api/notebooks/' + state.book.id, { method: 'PUT', body: { title: t } }); state.book.title = t; toast('Notebook renamed.', true); } catch (e) { toast(e.message); } };
$('#book-desc').onchange = async () => { try { await api('/api/notebooks/' + state.book.id, { method: 'PUT', body: { description: $('#book-desc').value } }); toast('Description saved.', true); } catch (e) { toast(e.message); } };
$('#book-pin').onclick = async () => { try { await api('/api/notebooks/' + state.book.id, { method: 'PUT', body: { pinned: !state.book.pinned } }); state.book.pinned = !state.book.pinned; $('#book-pin').setAttribute('aria-pressed', state.book.pinned); $('#book-pin').textContent = (state.book.pinned ? '★' : '☆') + ' Favorite'; } catch (e) { toast(e.message); } };
$('#book-del').onclick = () => deleteBook(state.book, false);
$('#doc-pin').onclick = async () => { const d = state.doc; try { await api('/api/documents/' + d.id, { method: 'PUT', body: { pinned: !d.pinned } }); d.pinned = !d.pinned; $('#doc-pin').setAttribute('aria-pressed', d.pinned); $('#doc-pin').textContent = (d.pinned ? '★' : '☆') + ' Favorite'; const row = state.docs.find(x => x.id === d.id); if (row) row.pinned = d.pinned; drawDocList(); } catch (e) { toast(e.message); } };
$('#doc-copy').onclick = async () => { try { await navigator.clipboard.writeText($('#editor-text').value); toast('Document copied.', true); } catch { toast('Copy failed. Switch to Edit, select the text and copy it manually.'); } };
$('#doc-export').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('#editor-text').value], { type: 'text/markdown' })); a.download = (state.doc.title.replace(/[^\w .-]+/g, '') || 'document') + '.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
$('#doc-continue').onclick = async () => { await flush(); try { const p = await api(`/api/documents/${state.doc.id}/continue`, { method: 'POST' }); sessionStorage.setItem('viora_research_prefill', JSON.stringify(p)); location.href = 'research.html'; } catch (e) { toast(e.message); } };
$('#doc-del').onclick = async () => {
  const d = state.doc, v = await ask({ title: 'Delete this document?', text: `“${d.title}” will be permanently deleted. This cannot be undone.`, ok: 'Delete permanently', danger: true });
  if (!v) return;
  try { await api('/api/documents/' + d.id, { method: 'DELETE' }); state.dirty = false; state.doc = null; toast('Document deleted.', true); location.hash = `#/n/${state.book.id}`; await openBook(state.book.id, ''); } catch (e) { toast(e.message); }
};

/* ---------- formatting toolbar for the Edit view (plain Markdown underneath, so Read, export and copy stay the same) ---------- */
function insertText(ta, text, start, end, selectFrom, selectTo) {
  ta.focus(); ta.setSelectionRange(start, end);
  /* execCommand keeps the browser's undo history; setRangeText is the fallback */
  if (!(document.execCommand && document.execCommand('insertText', false, text))) { ta.setRangeText(text, start, end, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
  ta.setSelectionRange(selectFrom ?? start + text.length, selectTo ?? selectFrom ?? start + text.length);
}
function wrapSel(ta, a, b, ph) {
  const s = ta.selectionStart, e = ta.selectionEnd, sel = ta.value.slice(s, e) || ph;
  if (ta.value.slice(s - a.length, s) === a && ta.value.slice(e, e + b.length) === b && s !== e) { insertText(ta, sel, s - a.length, e + b.length, s - a.length, s - a.length + sel.length); return; } /* second click removes it */
  insertText(ta, a + sel + b, s, e, s + a.length, s + a.length + sel.length);
}
function linePrefix(ta, kind) {
  const v = ta.value, s = ta.selectionStart, e = ta.selectionEnd, from = v.lastIndexOf('\n', s - 1) + 1; let to = v.indexOf('\n', e); if (to < 0) to = v.length;
  const lines = v.slice(from, to).split('\n'), strip = l => l.replace(/^\s*(?:#{1,4}\s+|[-*]\s+|\d+\.\s+)/, '');
  const re = { h2: /^## /, h3: /^### /, ul: /^[-*] /, ol: /^\d+\. / }[kind], all = lines.every(l => !l.trim() || re.test(l));
  const out = lines.map((l, i) => !l.trim() ? l : all ? strip(l) : (kind === 'h2' ? '## ' : kind === 'h3' ? '### ' : kind === 'ul' ? '- ' : (i + 1) + '. ') + strip(l)).join('\n');
  insertText(ta, out, from, to, from, from + out.length);
}
function format(kind) {
  const ta = $('#editor-text'); if (ta.hidden) return;
  if (kind === 'bold') wrapSel(ta, '**', '**', 'bold text');
  else if (kind === 'italic') wrapSel(ta, '_', '_', 'italic text');
  else if (kind === 'code') wrapSel(ta, '`', '`', 'code');
  else if (kind === 'link') { const s = ta.selectionStart, e = ta.selectionEnd, t = ta.value.slice(s, e) || 'link text', url = 'https://'; insertText(ta, `[${t}](${url})`, s, e, s + t.length + 3, s + t.length + 3 + url.length); }
  else if (kind === 'table') { const s = ta.selectionStart, pre = s && ta.value[s - 1] !== '\n' ? '\n\n' : ''; const t = pre + '| Column | Column |\n| --- | --- |\n| Cell | Cell |\n'; insertText(ta, t, s, ta.selectionEnd, s + pre.length + 2, s + pre.length + 8); }
  else linePrefix(ta, kind);
}
$$('#fmt-bar [data-fmt]').forEach(b => { b.onmousedown = e => e.preventDefault(); b.onclick = () => format(b.dataset.fmt); });
$('#editor-text').addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
  if (e.key.toLowerCase() === 'k') { e.preventDefault(); format('link'); } /* Ctrl+B and Ctrl+I are handled by slash.js */
});

/* ---------- duplicate, move, print, export everything, copy references, shortcuts ---------- */
$('#doc-dup').onclick = async () => {
  await flush(); const d = state.doc; if (!d) return;
  try {
    const c = await api(`/api/notebooks/${state.book.id}/documents`, { method: 'POST', body: { title: ('Copy of ' + d.title).slice(0, 120) } });
    await api('/api/documents/' + c.id, { method: 'PUT', body: { content: $('#editor-text').value } });
    toast('Duplicated. Sources are not copied to the new document.', true); location.hash = `#/n/${state.book.id}/d/${c.id}`;
  } catch (e) { toast(e.message); }
};
$('#doc-move').onclick = async () => {
  await flush(); const d = state.doc; if (!d) return;
  let list; try { list = (await api('/api/notebooks')).notebooks.filter(b => b.id !== state.book.id); } catch (e) { return toast(e.message); }
  if (!list.length) return toast('Create another notebook first, then you can move documents into it.');
  const v = await ask({ title: 'Move document', text: `Choose where “${d.title}” should go.`, fields: [{ name: 'to', label: 'Notebook', options: list.map(b => ({ value: b.id, label: b.title })) }], ok: 'Move' });
  if (!v?.to) return;
  try { await api('/api/documents/' + d.id, { method: 'PUT', body: { bookId: v.to } }); state.doc = null; toast('Moved to ' + (list.find(b => b.id === v.to)?.title || 'notebook') + '.', true); location.hash = `#/n/${v.to}/d/${d.id}`; } catch (e) { toast(e.message); }
};
$('#doc-print').onclick = async () => { await flush(); setMode('read'); setTimeout(() => print(), 50); };
$('#book-export').onclick = async () => {
  await flush(); const b = state.book; if (!b) return;
  try {
    const full = await api('/api/notebooks/' + b.id), parts = [`# ${b.title}\n\n${b.description ? '> ' + b.description + '\n\n' : ''}Exported ${new Date().toLocaleDateString(undefined, { dateStyle: 'long' })} · ${full.documents.length} document(s)`];
    for (let i = 0; i < full.documents.length; i++) { toast(`Collecting documents… ${i + 1}/${full.documents.length}`); const d = await api('/api/documents/' + full.documents[i].id); parts.push(String(d.content || '').trim() || '# ' + d.title); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([parts.join('\n\n---\n\n') + '\n'], { type: 'text/markdown' })); a.download = (b.title.replace(/[^\w .-]+/g, '') || 'notebook') + '.md'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast('Notebook exported.', true);
  } catch (e) { toast(e.message); }
};
$('#src-copy').onclick = async () => {
  const list = (state.doc?.sources || []).filter(s => !s.removed && s.analyzed);
  const text = (list.length ? list : (state.doc?.sources || []).filter(s => !s.removed)).map((s, i) => `${s.label || 'S' + (i + 1)}. ${s.title}${s.publisher ? ' — ' + s.publisher : ''}${s.publishedAt ? ' (' + s.publishedAt + ')' : ''}. ${s.url}`).join('\n');
  try { await navigator.clipboard.writeText(text); toast('References copied.', true); } catch { toast('Copy failed. Select the sources and copy them manually.'); }
};
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || $('#workspace').hidden || $('#doc').hidden || $('#dlg').open) return;
  const k = e.key.toLowerCase();
  if (k === 's') { e.preventDefault(); flush().then(() => state.doc && !state.dirty && toast('Saved.', true)); }
  else if (k === 'e') { e.preventDefault(); if (state.mode === 'edit') setMode('read'); else { setMode('edit'); $('#editor-text').focus(); } }
});

/* ---------- shell: icons, mobile navigation, boot ---------- */
$$('[data-book]').forEach(e => e.insertAdjacentHTML('afterbegin', coverIcon));
$$('[data-svg]').forEach(e => e.insertAdjacentHTML('afterbegin', ic(e.dataset.svg)));
const setNav = open => { $('#nav').classList.toggle('open', open); $('#scrim').hidden = !open; $('#open-nav').setAttribute('aria-expanded', open); };
$('#open-nav').onclick = () => setNav(true); $('#scrim').onclick = () => setNav(false);
if (!token) $('#gate').hidden = false; else { $('#app').hidden = false; go(); }

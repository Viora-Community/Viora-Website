(() => {
  'use strict';
  const API = 'https://viora-auth-website.onrender.com';
  const $ = s => document.querySelector(s);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const token = () => { try { return sessionStorage.getItem('viora_admin_session') || JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; } };
  const KIND_LABEL = { info: 'Info', success: 'Good news', warning: 'Heads-up', critical: 'Important' };
  const FB_KIND = { bug: 'Bug', idea: 'Idea', question: 'Question', praise: 'Praise' };
  const FB_STATUS = { new: 'New', in_progress: 'In progress', resolved: 'Resolved', archived: 'Archived' };
  let config = { announcements: [], maintenance: { on: false, message: '' }, season: { name: 'off', effects: true, accent: true } }, editing = null, busy = false;
  let feedback = [], counts = {}, fbFilter = 'all', selected = null;

  async function api(path, options = {}) {
    const response = await fetch(API + path, { ...options, headers: { Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json', ...(options.headers || {}) }, cache: 'no-store' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Request failed (' + response.status + ').');
    return data;
  }
  const flash = (id, message = '', error = false) => { const el = $(id); el.textContent = message; el.dataset.error = String(error); };
  const fail = (prefix, e) => { const el = $(prefix + '-error'); el.textContent = e.message || String(e); el.classList.add('show'); flash(prefix + '-status', '', true); };
  const clear = prefix => { const el = $(prefix + '-error'); el.textContent = ''; el.classList.remove('show'); };
  const toLocal = v => { if (!v) return ''; const d = new Date(v); if (isNaN(d)) return ''; const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); };
  const fromLocal = v => { if (!v) return ''; const d = new Date(v); return isNaN(d) ? '' : d.toISOString(); };
  const when = v => v ? new Date(v).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '';

  /* ---------- Announcements & maintenance ---------- */
  function stateOf(a, now = Date.now()) {
    if (a.active === false) return ['Off', 'off'];
    if (a.startsAt && Date.parse(a.startsAt) > now) return ['Scheduled', 'scheduled'];
    if (a.endsAt && Date.parse(a.endsAt) <= now) return ['Ended', 'off'];
    return ['Live', 'live'];
  }
  function scheduleText(a) {
    if (a.startsAt && a.endsAt) return when(a.startsAt) + ' → ' + when(a.endsAt);
    if (a.startsAt) return 'From ' + when(a.startsAt);
    if (a.endsAt) return 'Until ' + when(a.endsAt);
    return 'No schedule — shown until you turn it off';
  }
  function renderAnnouncements() {
    const list = $('#sc-list'), items = config.announcements || [];
    if (!items.length) { list.innerHTML = '<div class="sc-empty">No announcements yet. Create one to show a banner on every Viora page.</div>'; return; }
    list.innerHTML = items.map(a => { const [label, tone] = stateOf(a); return '<div class="sc-row"><div class="sc-row-copy"><b>' + esc(a.message) + '</b><span>' + esc(scheduleText(a)) + (a.linkUrl ? ' · link: ' + esc(a.linkLabel || 'Learn more') : '') + '</span></div>' +
      '<span class="sc-chip" data-kind="' + esc(a.kind) + '">' + esc(KIND_LABEL[a.kind] || a.kind) + '</span><span class="sc-chip" data-tone="' + tone + '">' + label + '</span>' +
      '<div class="sc-actions"><button class="btn" type="button" data-sc="toggle" data-id="' + esc(a.id) + '">' + (a.active === false ? 'Turn on' : 'Turn off') + '</button><button class="btn" type="button" data-sc="edit" data-id="' + esc(a.id) + '">Edit</button><button class="btn danger" type="button" data-sc="delete" data-id="' + esc(a.id) + '">Delete</button></div></div>'; }).join('');
  }
  function renderMaintenance() {
    const m = config.maintenance || {};
    $('#sc-maint-on').checked = !!m.on; $('#sc-maint-state').textContent = m.on ? 'On — visitors see the banner' : 'Off';
    if (document.activeElement !== $('#sc-maint-msg')) $('#sc-maint-msg').value = m.message || '';
    updateMaintPreview();
  }
  function updateMaintPreview() { const t = $('#sc-maint-msg').value.trim(); $('#sc-maint-preview').textContent = t || 'Your maintenance message will look like this.'; }
  function renderSeason() {
    const s = config.season || { name: 'off', effects: true, accent: true };
    $('#sc-season').value = s.name; $('#sc-season-effects').checked = s.effects !== false; $('#sc-season-accent').checked = s.accent !== false;
  }
  function formValues() {
    const f = $('#sc-form').elements;
    return { id: editing || undefined, message: f.message.value.trim(), kind: f.kind.value, linkUrl: f.linkUrl.value.trim(), linkLabel: f.linkLabel.value.trim(), startsAt: fromLocal(f.startsAt.value), endsAt: fromLocal(f.endsAt.value), active: f.active.checked, dismissible: f.dismissible.checked };
  }
  function updateFormPreview() {
    const v = formValues(), el = $('#sc-form-preview'); el.dataset.kind = v.kind;
    el.textContent = (v.message || 'Your announcement will look like this.') + (v.linkUrl ? '  ' + (v.linkLabel || 'Learn more') + ' →' : '');
  }
  function openForm(a = null) {
    editing = a ? a.id : null; const f = $('#sc-form'), e = f.elements;
    e.message.value = a?.message || ''; e.kind.value = a?.kind || 'info'; e.linkUrl.value = a?.linkUrl || ''; e.linkLabel.value = a?.linkLabel || '';
    e.startsAt.value = toLocal(a?.startsAt); e.endsAt.value = toLocal(a?.endsAt); e.active.checked = a ? a.active !== false : true; e.dismissible.checked = a ? a.dismissible !== false : true;
    f.hidden = false; updateFormPreview(); e.message.focus();
  }
  const closeForm = () => { $('#sc-form').hidden = true; editing = null; };
  async function saveConfig(message) {
    if (busy) return; busy = true; clear('#sc'); flash('#sc-status', 'Saving…');
    try {
      const data = await api('/api/admin/site', { method: 'POST', body: JSON.stringify({ announcements: config.announcements, maintenance: config.maintenance, season: config.season }) });
      if (config.season && !data.config.season) throw new Error('The auth server does not support seasons yet. Deploy the latest Viora-auth, then save again.');
      config = data.config; renderAnnouncements(); renderMaintenance(); renderSeason(); flash('#sc-status', message + ' It is live on Viora pages now.');
    } catch (e) { fail('#sc', e); await loadSite(true); } finally { busy = false; }
  }
  async function loadSite(quiet) {
    clear('#sc'); if (!quiet) flash('#sc-status', 'Loading site settings…');
    try { const data = await api('/api/admin/site'); config = data.config; renderAnnouncements(); renderMaintenance(); renderSeason(); if (!quiet) flash('#sc-status', 'Loaded from private server storage.'); }
    catch (e) { fail('#sc', e); }
  }

  /* ---------- Feedback inbox ---------- */
  const visible = () => {
    const kind = $('#fb-kind').value, q = $('#fb-search').value.trim().toLowerCase();
    return feedback.filter(f => (fbFilter === 'all' || f.status === fbFilter) && (!kind || f.kind === kind) && (!q || (f.message + ' ' + (f.note || '')).toLowerCase().includes(q)));
  };
  function renderFeedback() {
    const total = feedback.length;
    $('#fb-stats').innerHTML = ['new', 'in_progress', 'resolved', 'archived'].map(s => '<div class="sc-stat"><b>' + FB_STATUS[s] + '</b><strong>' + (counts[s] || 0) + '</strong></div>').join('');
    $('#fb-tabs').innerHTML = [['all', 'All', total], ...Object.entries(FB_STATUS).map(([k, v]) => [k, v, counts[k] || 0])].map(([k, label, n]) => '<button class="sc-tab' + (fbFilter === k ? ' active' : '') + '" type="button" role="tab" aria-selected="' + (fbFilter === k) + '" data-fb-tab="' + k + '">' + label + '<span>' + n + '</span></button>').join('');
    const rows = visible(); $('#fb-count').textContent = rows.length + ' of ' + total;
    $('#fb-list').innerHTML = rows.length ? rows.map(f => '<button class="sc-fb-item" type="button" data-fb-id="' + esc(f.id) + '" aria-current="' + (selected === f.id) + '"><small><span class="sc-chip" data-tone="' + esc(f.status) + '">' + esc(FB_STATUS[f.status] || f.status) + '</span><span>' + esc(FB_KIND[f.kind] || f.kind) + '</span><span>' + esc(when(f.createdAt)) + '</span></small><p>' + esc(f.message) + '</p></button>').join('')
      : '<div class="sc-empty">' + (total ? 'No messages match these filters.' : 'No feedback yet. Messages sent from the Viora help page will appear here.') + '</div>';
    renderDetail();
  }
  function renderDetail() {
    const f = feedback.find(x => x.id === selected), box = $('#fb-detail');
    if (!f) { box.innerHTML = '<div class="sc-empty">Select a message to read it, set its status and leave a private note.</div>'; return; }
    box.innerHTML = '<div class="sc-actions"><span class="sc-chip">' + esc(FB_KIND[f.kind] || f.kind) + '</span><span class="subtle" style="font-size:11px">Received ' + esc(when(f.createdAt)) + '</span></div>' +
      '<div class="sc-quote">' + esc(f.message) + '</div>' + (f.page ? '<p class="subtle" style="font-size:11px;margin:0">Sent from ' + esc(f.page) + '</p>' : '') +
      '<div class="sc-form"><label>Status<select class="select" id="fb-status-select">' + Object.entries(FB_STATUS).map(([k, v]) => '<option value="' + k + '"' + (f.status === k ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label>' +
      '<label>Private note (only admins see this)<textarea id="fb-note" maxlength="2000">' + esc(f.note || '') + '</textarea></label></div>' +
      '<div class="sc-actions"><button class="btn primary" type="button" data-fb-action="save">Save changes</button><button class="btn danger" type="button" data-fb-action="delete">Delete permanently</button></div>';
  }
  async function loadFeedback() {
    clear('#fb'); flash('#fb-status', 'Loading feedback…');
    try { const data = await api('/api/admin/feedback'); feedback = data.feedback || []; counts = data.counts || {}; if (!feedback.some(f => f.id === selected)) selected = null; renderFeedback(); flash('#fb-status', data.total > data.shown ? 'Showing the newest ' + data.shown + ' of ' + data.total + ' messages.' : 'Feedback loaded.'); }
    catch (e) { fail('#fb', e); }
  }
  async function saveFeedback() {
    const f = feedback.find(x => x.id === selected); if (!f) return;
    try { const data = await api('/api/admin/feedback/update', { method: 'POST', body: JSON.stringify({ id: f.id, status: $('#fb-status-select').value, note: $('#fb-note').value }) });
      Object.assign(f, data.item); counts = {}; for (const x of feedback) counts[x.status] = (counts[x.status] || 0) + 1; renderFeedback(); flash('#fb-status', 'Saved.'); }
    catch (e) { fail('#fb', e); }
  }
  async function deleteFeedback() {
    const f = feedback.find(x => x.id === selected); if (!f || !confirm('Delete this feedback permanently? This cannot be undone.')) return;
    try { await api('/api/admin/feedback/delete', { method: 'POST', body: JSON.stringify({ id: f.id }) }); feedback = feedback.filter(x => x.id !== f.id); selected = null; counts = {}; for (const x of feedback) counts[x.status] = (counts[x.status] || 0) + 1; renderFeedback(); flash('#fb-status', 'Deleted.'); }
    catch (e) { fail('#fb', e); }
  }

  /* ---------- wiring ---------- */
  $('#nav').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (!b) return; if (b.dataset.view === 'features') loadSite(); if (b.dataset.view === 'feedback') loadFeedback(); });
  $('#sc-refresh').addEventListener('click', () => loadSite());
  $('#sc-add').addEventListener('click', () => openForm());
  $('#sc-cancel').addEventListener('click', closeForm);
  $('#sc-form').addEventListener('input', updateFormPreview);
  $('#sc-form').addEventListener('submit', async e => {
    e.preventDefault(); const v = formValues(); if (!v.message) return;
    const list = config.announcements.slice(), i = list.findIndex(a => a.id === editing);
    if (i >= 0) list[i] = { ...list[i], ...v, id: list[i].id }; else list.unshift(v);
    config = { ...config, announcements: list }; closeForm(); await saveConfig('Announcement saved.');
  });
  $('#sc-list').addEventListener('click', async e => {
    const b = e.target.closest('[data-sc]'); if (!b) return; const a = config.announcements.find(x => x.id === b.dataset.id); if (!a) return;
    if (b.dataset.sc === 'edit') return openForm(a);
    if (b.dataset.sc === 'toggle') { a.active = a.active === false; return saveConfig(a.active ? 'Announcement turned on.' : 'Announcement turned off.'); }
    if (b.dataset.sc === 'delete' && confirm('Delete this announcement?')) { config.announcements = config.announcements.filter(x => x !== a); return saveConfig('Announcement deleted.'); }
  });
  $('#sc-maint-msg').addEventListener('input', updateMaintPreview);
  $('#sc-maint-on').addEventListener('change', () => { $('#sc-maint-state').textContent = $('#sc-maint-on').checked ? 'On — visitors see the banner' : 'Off'; });
  $('#sc-maint-save').addEventListener('click', () => {
    const on = $('#sc-maint-on').checked, message = $('#sc-maint-msg').value.trim();
    if (on && !message) return fail('#sc', new Error('Write the maintenance message people will see before turning it on.'));
    config = { ...config, maintenance: { ...config.maintenance, on, message } }; saveConfig(on ? 'Maintenance notice is on.' : 'Maintenance notice saved (off).');
  });
  $('#sc-season-save').addEventListener('click', () => {
    config = { ...config, season: { name: $('#sc-season').value, effects: $('#sc-season-effects').checked, accent: $('#sc-season-accent').checked } };
    saveConfig('Season saved.');
  });
  $('#fb-refresh').addEventListener('click', loadFeedback);
  $('#fb-kind').addEventListener('change', renderFeedback);
  $('#fb-search').addEventListener('input', renderFeedback);
  $('#fb-tabs').addEventListener('click', e => { const b = e.target.closest('[data-fb-tab]'); if (b) { fbFilter = b.dataset.fbTab; renderFeedback(); } });
  $('#fb-list').addEventListener('click', e => { const b = e.target.closest('[data-fb-id]'); if (b) { selected = b.dataset.fbId; renderFeedback(); } });
  $('#fb-detail').addEventListener('click', e => { const b = e.target.closest('[data-fb-action]'); if (!b) return; if (b.dataset.fbAction === 'save') saveFeedback(); else deleteFeedback(); });
  document.addEventListener('click', e => { const g = e.target.closest('[data-goto]'); if (g?.dataset.goto === 'features') loadSite(); if (g?.dataset.goto === 'feedback') loadFeedback(); });
})();

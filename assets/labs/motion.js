/* Viora Motion page logic (image generation). No build step, no dependencies. The NVIDIA key stays on the Viora server; this file only talks to
   Viora's API with the visitor's own session token. */
(() => {
'use strict';
const API = 'https://viora-auth-website.onrender.com';
const $ = id => document.getElementById(id);
const el = {};
['loading', 'gate', 'gate-title', 'gate-text', 'signin', 'off', 'off-text', 'studio', 'form', 'prompt', 'count', 'flash-out', 'aspect', 'error', 'go', 'go-label', 'clear', 'cost',
  'empty', 'progress', 'gen-text', 'elapsed', 'cancel', 'result', 'img-out', 'download', 'again', 'meta', 'usage', 'who']
  .forEach(id => { el[id] = $('mo-' + id); });

const state = { token: '', limits: null, busy: false, flashBusy: false, tick: 0, startedAt: 0, ctl: null };

const session = () => { try { const s = JSON.parse(localStorage.getItem('viora_session') || 'null'); return s && s.token ? s : null; } catch { return null; } };
const fmtTime = ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const show = (node, on) => { if (node) node.hidden = !on; };

function showError(message) { el.error.textContent = message || ''; show(el.error, !!message); if (message) el.error.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }

/* One fetch helper: bearer token, a timeout, and friendly errors. The hosted API sleeps when idle, so a first request can take a while. */
async function api(path, { method = 'GET', body, timeout = 60000, signal } = {}) {
  let res;
  const timer = AbortSignal.timeout(timeout);
  try {
    res = await fetch(API + path, { method, headers: { Authorization: 'Bearer ' + state.token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: signal ? AbortSignal.any([signal, timer]) : timer });
  } catch (e) {
    if (e && e.name === 'AbortError' && signal && signal.aborted) { const err = new Error('Cancelled.'); err.cancelled = true; throw err; }
    const err = new Error(e && e.name === 'TimeoutError' ? 'Viora’s server took too long to answer. It may be waking up, so try again in a moment.' : 'Couldn’t reach Viora’s server. Check your connection and try again.');
    err.network = true; throw err;
  }
  if (res.status === 401) { const err = new Error('Your session expired. Please sign in again.'); err.auth = true; throw err; }
  let data = {}; try { data = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) { const err = new Error(data.error || 'Something went wrong. Please try again.'); err.status = res.status; err.code = data.code; err.data = data; throw err; }
  return data;
}

/* ---------- sign-in gate ---------- */
function gate(title, text) {
  show(el.loading, false); show(el.studio, false); show(el.off, false);
  el['gate-title'].textContent = title; el['gate-text'].textContent = text; show(el.gate, true);
}
el.signin.addEventListener('click', () => { try { sessionStorage.setItem('viora_next', '/labs/motion'); } catch { /* storage blocked: they land in the app instead */ } location.href = '/login.html'; });

/* ---------- limits / status ---------- */
function paintStatus(st) {
  state.limits = st.limits;
  if (st.limits.dailyLimit != null) { el.usage.textContent = st.limits.remainingToday + ' of ' + st.limits.dailyLimit + ' images left today'; show(el.usage, true); } else show(el.usage, false);
  if (st.limits.creditCost > 0) { el.cost.textContent = 'Each image uses ' + st.limits.creditCost + ' credits. Failed images are refunded.'; show(el.cost, true); } else show(el.cost, false);
}
async function refreshStatus() { try { paintStatus(await api('/api/motion/status', { timeout: 20000 })); } catch { /* the usage pill just stays as it was */ } }

/* ---------- prompt + Viora Flash ---------- */
const syncCount = () => { el.count.textContent = el.prompt.value.length + ' / 1000'; };
el.prompt.addEventListener('input', syncCount);
el.prompt.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); el.form.requestSubmit(); } });

async function flash(mode, button) {
  if (state.flashBusy) return;
  const prompt = el.prompt.value.trim();
  if ((mode === 'improve' || mode === 'expand') && prompt.length < 2) { showError('Type a short description first, then ask Viora Flash to ' + mode + ' it. Or tap “Give me ideas”.'); el.prompt.focus(); return; }
  showError(''); state.flashBusy = true; button.classList.add('mo-busy'); document.querySelectorAll('[data-flash]').forEach(b => { b.disabled = true; });
  try {
    const out = await api('/api/motion/prompt', { method: 'POST', body: { mode, prompt }, timeout: 70000 });
    el['flash-out'].textContent = '';
    if (out.prompt) {
      el.prompt.value = out.prompt; syncCount(); el.prompt.focus();
      const p = document.createElement('p'); p.textContent = 'Viora Flash updated your prompt. Edit it or generate when you’re ready.'; el['flash-out'].append(p);
    } else {
      const h = document.createElement('h3'), ul = document.createElement('ul'); h.textContent = mode === 'ideas' ? 'Tap an idea to use it' : 'Tips for better results';
      for (const item of out.items) {
        const li = document.createElement('li');
        if (mode === 'ideas') { const b = document.createElement('button'); b.type = 'button'; b.textContent = item; b.addEventListener('click', () => { el.prompt.value = item; syncCount(); el.prompt.focus(); }); li.append(b); }
        else { li.className = 'mo-tip'; li.textContent = item; }
        ul.append(li);
      }
      el['flash-out'].append(h, ul);
    }
    show(el['flash-out'], true);
  } catch (e) { if (e.auth) return gate('Session expired', e.message); showError(e.message); }
  finally { state.flashBusy = false; button.classList.remove('mo-busy'); document.querySelectorAll('[data-flash]').forEach(b => { b.disabled = false; }); }
}
document.querySelectorAll('[data-flash]').forEach(b => b.addEventListener('click', () => flash(b.dataset.flash, b)));

/* ---------- generation ---------- */
function paintPanel(which) { show(el.empty, which === 'empty'); show(el.progress, which === 'progress'); show(el.result, which === 'result'); }
function setBusy(on) {
  state.busy = on; el.go.disabled = on; el['go-label'].textContent = on ? 'Generating…' : 'Generate image';
  el.form.querySelectorAll('select, textarea, [data-flash]').forEach(n => { n.disabled = on; });
}
function startClock() { stopClock(); state.startedAt = Date.now(); const paint = () => { el.elapsed.textContent = fmtTime(Date.now() - state.startedAt); }; paint(); state.tick = setInterval(paint, 1000); }
function stopClock() { clearInterval(state.tick); state.tick = 0; }

/* The picture arrives as a data URL; turn it into a blob so Download works everywhere and the page holds one copy. */
let blobUrl = '';
async function toBlobUrl(dataUrl) { const blob = await (await fetch(dataUrl)).blob(); if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = URL.createObjectURL(blob); return blobUrl; }
function clearResult() { if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = ''; } el['img-out'].removeAttribute('src'); el.download.removeAttribute('href'); }

el.form.addEventListener('submit', async e => {
  e.preventDefault(); if (state.busy) return; showError('');
  const prompt = el.prompt.value.trim();
  if (prompt.length < 3) { showError('Describe the picture you want (at least a few words).'); el.prompt.focus(); return; }
  clearResult(); setBusy(true); paintPanel('progress'); startClock(); state.ctl = new AbortController();
  try {
    const out = await api('/api/motion/generate', { method: 'POST', timeout: 90000, signal: state.ctl.signal, body: { prompt, aspect: el.aspect.value } });
    const url = await toBlobUrl(out.image.dataUrl);
    el['img-out'].src = url; el['img-out'].alt = prompt.slice(0, 200); el.download.href = url;
    el.download.download = 'viora-image-' + new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') + '.jpg';
    el.meta.textContent = 'Made with ' + (out.model || 'FLUX.1 Schnell') + ' · ' + out.options.width + ' × ' + out.options.height + ' · ' + fmtTime(out.elapsedMs) + ' to generate';
    paintPanel('result'); el.result.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } catch (err) {
    paintPanel('empty');
    if (err.auth) { stopClock(); setBusy(false); return gate('Session expired', err.message); }
    if (!err.cancelled) showError(err.message);
  } finally { stopClock(); setBusy(false); state.ctl = null; refreshStatus(); }
});

el.cancel.addEventListener('click', () => { if (state.ctl) state.ctl.abort(); });
el.again.addEventListener('click', () => { clearResult(); paintPanel('empty'); showError(''); el.prompt.focus(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
el.clear.addEventListener('click', () => {
  if (state.ctl) state.ctl.abort();
  clearResult(); el.prompt.value = ''; syncCount(); show(el['flash-out'], false); el['flash-out'].textContent = ''; showError(''); paintPanel('empty'); el.aspect.value = '1_1';
});
window.addEventListener('pagehide', () => { if (blobUrl) URL.revokeObjectURL(blobUrl); });

/* ---------- start ---------- */
(async function boot() {
  const s = session();
  if (!s) return gate('Sign in to use Viora Motion', 'Image generation uses your Viora account so usage limits stay fair for everyone.');
  state.token = s.token;
  if (s.email) { el.who.textContent = s.email; show(el.who, true); }
  el.loading.classList.add('mo-pulse');
  let st;
  try { st = await api('/api/motion/status', { timeout: 70000 }); }
  catch (e) { el.loading.classList.remove('mo-pulse'); if (e.auth) { try { localStorage.removeItem('viora_session'); } catch { /* ignore */ } return gate('Please sign in again', e.message); } el.loading.textContent = e.message; return; }
  show(el.loading, false);
  if (!st.available) { el['off-text'].textContent = st.reason === 'disabled' ? 'Viora Motion has been switched off for now. Please check back soon.' : 'Viora Motion is still being set up. Please check back soon.'; return show(el.off, true); }
  paintStatus(st); show(el.studio, true); syncCount();
})();
})();

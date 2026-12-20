/* Pictures inside an answer: a responsive gallery above the reply text, a loading shimmer, a click-to-enlarge viewer, and
   honest states for "searching", "none found", "unavailable" and "this picture would not load".
   The server (Viora-auth, images.js) searches and sends ONLY validated https addresses on two hosts; this file checks them
   again before putting any in the page, builds markup from escaped values, and never loads an original image site. */

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MAX = 6;
const imageHost = h => h === 'upload.wikimedia.org' || h === 'imgs.search.brave.com' || h.endsWith('.search.brave.com');
const KNOWN = new Set(['searching', 'ready', 'none', 'unavailable']);

function httpsUrl(value, hostOk) {
  try {
    const u = new URL(String(value || ''));
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    if (hostOk && !hostOk(u.hostname.toLowerCase())) return '';
    return u.href;
  } catch { return ''; }
}
const text = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const dim = v => Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) < 20000 ? Math.round(Number(v)) : 0;

/** The pictures of an event, with anything doubtful dropped. */
export function cleanImages(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    const thumb = httpsUrl(raw?.thumb, imageHost), pageUrl = httpsUrl(raw?.pageUrl);
    if (!thumb || !pageUrl) continue;
    out.push({ id: text(raw.id, 12) || 'i' + (out.length + 1), title: text(raw.title, 140) || 'Image', thumb, pageUrl, source: text(raw.source, 80), width: dim(raw.width), height: dim(raw.height), credit: text(raw.credit, 160) });
    if (out.length >= MAX) break;
  }
  return out;
}

/** The state kept on a message from a `viora_images` event (or null when the event is unusable). */
export function normalizeEvent(event) {
  if (!event || typeof event !== 'object' || !KNOWN.has(event.state)) return null;
  const images = event.state === 'ready' ? cleanImages(event.images) : [];
  const state = event.state === 'ready' && !images.length ? 'unavailable' : event.state;
  return { state, query: text(event.query, 100), providerLabel: text(event.providerLabel, 40), message: text(event.message, 160), images };
}

/** What is saved with a chat: finished galleries only. A search that was still running when the page closed is dropped. */
export const forSave = g => (g && (g.state === 'ready' || g.state === 'none' || g.state === 'unavailable') ? { state: g.state, query: g.query, providerLabel: g.providerLabel, message: g.message, images: g.images } : undefined);

const loaded = new Set(); // addresses that already loaded in this tab: the thread is rebuilt often, and these must not flash a loading state again
const ratio = i => (i.width > 0 && i.height > 0 ? Math.min(Math.max(i.width / i.height, 0.6), 2.4) : 1.4);

/**
 * Markup for one message's gallery. `index` is the message's place in the chat, `failed` the ids that would not load, and
 * `live` whether the reply is still being written (a search that never finished is not shown as "searching" for ever).
 */
export function galleryHtml(g, { index = 0, failed = [], live = false } = {}) {
  if (!g) return '';
  if (g.state === 'searching') return live ? '<div class="vi-gal vi-gal-wait" role="status" aria-live="polite"><div class="vi-gal-row" aria-hidden="true"><span class="vi-skel"></span><span class="vi-skel"></span><span class="vi-skel vi-skel-wide"></span></div><div class="vi-gal-note">Searching for pictures…</div></div>' : '';
  if (g.state === 'none') return `<div class="vi-gal vi-gal-empty" role="status"><div class="vi-gal-note">${esc(g.message || 'No pictures were found for this.')}</div></div>`;
  if (g.state === 'unavailable') return `<div class="vi-gal vi-gal-empty" role="status"><div class="vi-gal-note">${esc(g.message || 'Image search is unavailable right now, so no pictures are shown.')}</div></div>`;
  const shown = (g.images || []).filter(i => !failed.includes(i.id));
  if (!shown.length) return '<div class="vi-gal vi-gal-empty" role="status"><div class="vi-gal-note">These pictures could not be loaded. Check your connection and try again.</div></div>';
  const figs = shown.map(i => {
    const r = ratio(i), ready = loaded.has(i.thumb);
    return `<figure class="vi-fig" style="flex:${Math.round(r * 100)} 1 ${Math.round(r * 150)}px;max-width:${Math.round(r * 250)}px"><button type="button" class="vi-img${ready ? '' : ' is-loading'}" data-vi-open="${index}:${esc(i.id)}" style="aspect-ratio:${r.toFixed(3)}" aria-label="View larger: ${esc(i.title)}" title="${esc(i.title)}"><img src="${esc(i.thumb)}" alt="${esc(i.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-vi-id="${esc(i.id)}"${i.width && i.height ? ` width="${i.width}" height="${i.height}"` : ''}></button><figcaption><span>${esc(i.source)}</span></figcaption></figure>`;
  }).join('');
  const via = g.providerLabel ? `Images via ${esc(g.providerLabel)}. ` : '';
  return `<div class="vi-gal${shown.length === 1 ? ' vi-gal-one' : ''}" role="group" aria-label="Pictures${g.query ? ' of ' + esc(g.query) : ''}"><div class="vi-gal-row">${figs}</div><div class="vi-gal-foot">${via}Open a picture to see its source and check how it may be used.</div></div>`;
}

/* ---------------- enlarged view ---------------- */
let viewer = null, view = { list: [], at: 0, opener: null };

function ensureViewer() {
  if (viewer) return viewer;
  const d = document.createElement('dialog');
  d.id = 'vi-lightbox'; d.className = 'vi-lightbox'; d.setAttribute('aria-label', 'Picture viewer');
  d.innerHTML = '<div class="vi-lb-bar"><span class="vi-lb-count" aria-live="polite"></span><button type="button" class="vi-lb-close" aria-label="Close picture viewer">×</button></div>'
    + '<div class="vi-lb-stage"><button type="button" class="vi-lb-nav vi-lb-prev" aria-label="Previous picture">‹</button><div class="vi-lb-frame is-loading"><img class="vi-lb-img" alt="" referrerpolicy="no-referrer" decoding="async"></div><button type="button" class="vi-lb-nav vi-lb-next" aria-label="Next picture">›</button></div>'
    + '<div class="vi-lb-info"><div class="vi-lb-title"></div><div class="vi-lb-credit"></div><a class="vi-lb-src" target="_blank" rel="noopener noreferrer nofollow">Open source page</a><div class="vi-lb-note"></div></div>';
  document.body.append(d);
  const img = d.querySelector('.vi-lb-img'), frame = d.querySelector('.vi-lb-frame');
  img.addEventListener('load', () => frame.classList.remove('is-loading'));
  img.addEventListener('error', () => { frame.classList.remove('is-loading'); d.querySelector('.vi-lb-note').textContent = 'This picture could not be loaded. Use the source link to see it.'; });
  d.querySelector('.vi-lb-close').onclick = () => d.close();
  d.querySelector('.vi-lb-prev').onclick = () => step(-1);
  d.querySelector('.vi-lb-next').onclick = () => step(1);
  d.addEventListener('click', e => { if (e.target === d) d.close(); }); // the backdrop
  d.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); } });
  d.addEventListener('close', () => { img.removeAttribute('src'); try { view.opener?.focus?.(); } catch { /* the opener may be gone after a re-render */ } });
  viewer = d;
  return d;
}
function show() {
  const d = ensureViewer(), i = view.list[view.at];
  if (!i) return;
  const img = d.querySelector('.vi-lb-img'), frame = d.querySelector('.vi-lb-frame');
  frame.classList.add('is-loading'); d.querySelector('.vi-lb-note').textContent = '';
  img.alt = i.title; img.src = i.thumb;
  d.querySelector('.vi-lb-title').textContent = i.title;
  d.querySelector('.vi-lb-credit').textContent = i.credit || (i.source ? 'From ' + i.source : '');
  const a = d.querySelector('.vi-lb-src'); a.href = i.pageUrl; a.textContent = 'Open source page' + (i.source ? ' · ' + i.source : '');
  d.querySelector('.vi-lb-count').textContent = view.list.length > 1 ? `${view.at + 1} of ${view.list.length}` : '';
  d.classList.toggle('is-single', view.list.length < 2);
}
function step(by) { if (view.list.length < 2) return; view.at = (view.at + by + view.list.length) % view.list.length; show(); }

export function openViewer(list, id, opener = null) {
  const at = list.findIndex(i => i.id === id);
  if (at < 0 || typeof HTMLDialogElement === 'undefined') return false;
  view = { list, at, opener };
  const d = ensureViewer();
  show();
  if (!d.open) d.showModal();
  d.querySelector('.vi-lb-close').focus();
  return true;
}

/**
 * Connects the page: clicking a picture opens the viewer; a picture that loads is remembered (no loading flash after the
 * thread is rebuilt); one that fails is reported through onFail so the page can hide it.
 * getGallery(index) returns the message's gallery state.
 */
export function wireGallery({ getGallery, onFail }) {
  document.addEventListener('click', e => {
    const open = e.target.closest?.('[data-vi-open]');
    if (!open) return;
    const [index, id] = String(open.dataset.viOpen).split(/:(.*)/s);
    const g = getGallery(Number(index));
    if (g?.images?.length) openViewer(g.images.filter(i => !g.failed?.includes(i.id)), id, open);
  });
  document.addEventListener('load', e => {
    const img = e.target;
    if (img?.matches?.('.vi-img > img')) { loaded.add(img.currentSrc || img.src); img.parentElement.classList.remove('is-loading'); }
  }, true);
  document.addEventListener('error', e => {
    const img = e.target;
    if (!img?.matches?.('.vi-img > img')) return;
    const holder = img.closest('[data-vi-open]');
    const [index, id] = String(holder?.dataset.viOpen || '').split(/:(.*)/s);
    if (holder) onFail(Number(index), id);
  }, true);
}

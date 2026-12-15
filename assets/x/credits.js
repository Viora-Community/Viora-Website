/* Viora credits: the circular indicator in the chat header and its usage panel.

   The server (viora-auth, /api/credits) is the only source of truth. This module only displays what the server says:
   - GET /api/credits on load, every 60 s while the tab is visible, when the tab regains focus, and right after the
     reset time passes;
   - the X-Viora-Credits header that every paid AI response carries (new balance straight after the charge);
   - a refresh shortly after each answer finishes (a failed answer is refunded on the server).
   The last answer is also kept in this browser (assets/x/saved-copy.js), only to show it while the server is
   unreachable; it is never sent back. The countdown is computed from the server's resetAt and corrected for clock skew
   with the server's own time, so a refresh, a sign-out or another device all show the same moment.

   The pure helpers are exported for unit tests (tests/credits.test.mjs). */

export const LOW_FRACTION = 0.2;
const TEMPORARY_NOTE = 'Your balance cannot be read right now, so you have temporary credits. What you use is taken off your balance later.';

/** 'unlimited' | 'empty' | 'low' | 'ok' */
export function ringState(v) {
  if (!v || v.unlimited) return 'unlimited';
  if (!(v.remaining > 0)) return 'empty';
  const total = Math.max(v.total || 0, v.remaining);
  return total > 0 && v.remaining / total <= LOW_FRACTION ? 'low' : 'ok';
}

/** Share of the ring that is lit, 0..1. */
export function ringFraction(v) {
  if (!v || v.unlimited) return 1;
  const total = Math.max(v.total || 0, v.remaining || 0);
  return total > 0 ? Math.max(0, Math.min(1, (v.remaining || 0) / total)) : 0;
}

/** "4h 12m 05s", "12m 05s", "05s". */
export function formatCountdown(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '0s';
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const p = n => String(n).padStart(2, '0');
  return h ? `${h}h ${p(m)}m ${p(sec)}s` : m ? `${m}m ${p(sec)}s` : `${p(sec)}s`;
}

export const compact = n => (!Number.isFinite(n) ? '—' : n >= 100000 ? Math.round(n / 1000) + 'k' : n >= 10000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n));

const FEATURE_NAMES = { flash: 'Viora Flash', search: 'Pro Search', math: 'Code & Math', humanize: 'Humanizer', planner: 'Planner', voiceInput: 'Voice input', voiceOutput: 'Voice reply', utility: 'Background helper' };
/** One ledger entry as { title, detail, amount, tone }. */
export function describeEntry(e) {
  const f = FEATURE_NAMES[e.feature] || 'AI request';
  switch (e.type) {
    case 'spend': return { title: f, detail: 'Used', amount: e.amount, tone: 'spend' };
    case 'refund': return { title: f, detail: e.note || 'Refunded', amount: e.amount, tone: 'refund' };
    case 'purchase': return { title: 'Credits bought', detail: e.note || 'From the Viora Shop', amount: e.amount, tone: 'grant' };
    case 'grant': return { title: 'Bonus credits added', detail: e.note || 'By an administrator', amount: e.amount, tone: 'grant' };
    case 'remove': return { title: 'Credits removed', detail: e.note || 'By an administrator', amount: e.amount, tone: 'spend' };
    case 'allowance': return { title: 'Allowance changed', detail: e.note || 'By an administrator', amount: 0, tone: 'info' };
    case 'admin_reset': return { title: 'Credits reset', detail: e.note || 'By an administrator', amount: 0, tone: 'info' };
    case 'window_reset': return { title: 'Allowance refilled', detail: 'Automatic reset', amount: e.amount, tone: 'refund' };
    default: return { title: 'Credit change', detail: e.note || '', amount: e.amount || 0, tone: 'info' };
  }
}

/** Merges the X-Viora-Credits header (sent with a charged response) into the last full status. */
export function mergeHeader(prev, header) {
  if (!header || typeof header !== 'object' || !Number.isFinite(header.remaining)) return prev;
  return { ...(prev || {}), remaining: header.remaining, total: header.total, used: header.used, resetAt: header.resetAt ?? prev?.resetAt ?? null, unlimited: false };
}

const PAID_PATH = /\/api\/(chat|speak|transcribe|planner\/assistant)(\?|$)/;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = iso => { try { return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch { return ''; } };
const fmtWhen = iso => {
  const t = Date.parse(iso); if (!Number.isFinite(t)) return '';
  const d = Date.now() - t;
  if (d < 60e3) return 'just now'; if (d < 3600e3) return Math.floor(d / 60e3) + ' min ago';
  if (d < 864e5) return Math.floor(d / 3600e3) + ' h ago';
  return new Date(t).toLocaleDateString([], { month: 'short', day: 'numeric' });
};

/** Mounts the indicator. Returns the controller (also exposed as window.VioraCredits). */
export function initCredits({ api, token, mount, onSignedOut = () => {} } = {}) {
  if (!mount || typeof document === 'undefined') return null;
  const R = 17, C = 2 * Math.PI * R;
  const wrap = document.createElement('div');
  wrap.className = 'vc-wrap';
  wrap.innerHTML = `
    <button type="button" class="vc-ring" data-state="loading" aria-haspopup="dialog" aria-expanded="false" aria-controls="vc-panel" title="Credits">
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <defs><linearGradient id="vc-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--vc-a)"/><stop offset="1" stop-color="var(--vc-b)"/></linearGradient></defs>
        <circle class="vc-track" cx="22" cy="22" r="${R}"/>
        <circle class="vc-arc" cx="22" cy="22" r="${R}" stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${C.toFixed(2)}"/>
      </svg>
      <span class="vc-num" aria-hidden="true">…</span>
      <span class="vc-of" aria-hidden="true"></span>
      <span class="sr-only vc-sr">Loading credits</span>
    </button>
    <section id="vc-panel" class="vc-panel" role="dialog" aria-label="Credit usage" hidden>
      <header class="vc-head">
        <div class="vc-big"><span class="vc-big-ring"></span><div><b class="vc-p-remaining">—</b><small>credits left</small></div></div>
        <button type="button" class="vc-close" aria-label="Close credit usage">✕</button>
      </header>
      <div class="vc-stats">
        <div><small>Remaining</small><b class="vc-p-rem2">—</b></div>
        <div><small>Total</small><b class="vc-p-total">—</b></div>
        <div><small>Used</small><b class="vc-p-used">—</b></div>
      </div>
      <div class="vc-bar"><i></i></div>
      <div class="vc-reset"><span class="vc-reset-label">Next reset</span><b class="vc-p-reset">—</b></div>
      <p class="vc-bonus" hidden></p>
      <a class="vc-buy" href="shop.html#credits">Buy credits with Viora Points</a>
      <h4>Recent usage</h4>
      <ol class="vc-list"><li class="vc-empty">No usage yet.</li></ol>
      <details class="vc-how">
        <summary>How credits work</summary>
        <div class="vc-how-body"></div>
      </details>
      <p class="vc-error" role="status" hidden></p>
    </section>`;
  mount.appendChild(wrap);
  const $ = s => wrap.querySelector(s);
  const btn = $('.vc-ring'), panel = $('#vc-panel'), arc = $('.vc-arc');
  let view = null, prevRemaining = NaN, skew = 0, tick = 0, pollTimer = 0, refreshTimer = 0, inflight = null, lastFetch = 0, resetWatch = 0;

  const remainingMs = () => (view?.resetAt ? Date.parse(view.resetAt) - (Date.now() + skew) : null);

  function paintCountdown() {
    const ms = remainingMs(), el = $('.vc-p-reset'), label = $('.vc-reset-label');
    if (!view || view.unlimited) { label.textContent = 'Reset'; el.textContent = 'Not needed'; return; }
    if (ms === null) { label.textContent = 'Next reset'; el.textContent = 'Starts with your next request'; return; }
    label.textContent = 'Next reset in';
    el.textContent = formatCountdown(ms);
    el.title = 'At ' + fmtTime(view.resetAt);
    if (ms <= 0 && Date.now() - lastFetch > 3000) refresh();
  }

  function paint() {
    const state = view ? ringState(view) : 'loading';
    const previous = btn.dataset.state;
    btn.dataset.state = state; wrap.dataset.state = state;
    if (state !== previous) {
      try { window.dispatchEvent(new CustomEvent('viora:credits-state', { detail: { state, remaining: view?.remaining } })); } catch {}
    }
    const frac = view ? ringFraction(view) : 0;
    arc.style.strokeDashoffset = String((C * (1 - frac)).toFixed(2));
    const num = $('.vc-num'), of = $('.vc-of');
    if (!view) { num.textContent = '…'; of.textContent = ''; }
    else if (view.unlimited) { num.textContent = '∞'; of.textContent = ''; }
    else {
      if (Number.isFinite(prevRemaining) && view.remaining < prevRemaining) { num.classList.remove('vc-bump'); void num.offsetWidth; num.classList.add('vc-bump'); }
      num.textContent = compact(view.remaining); of.textContent = '/' + compact(view.total);
    }
    prevRemaining = !view || view.unlimited ? NaN : view.remaining;
    const sr = !view ? 'Loading credits' : view.unlimited ? 'Unlimited credits' : `${view.remaining} of ${view.total} credits left${state === 'low' ? ', running low' : state === 'empty' ? ', out of credits' : ''}`;
    $('.vc-sr').textContent = sr; btn.title = sr + ' · open usage';
    if (!view) return;
    const u = view.unlimited;
    $('.vc-p-remaining').textContent = u ? 'Unlimited' : view.remaining.toLocaleString();
    $('.vc-p-rem2').textContent = u ? '∞' : view.remaining.toLocaleString();
    $('.vc-p-total').textContent = u ? '∞' : (view.total ?? 0).toLocaleString();
    $('.vc-p-used').textContent = (view.used ?? 0).toLocaleString();
    $('.vc-bar i').style.width = (frac * 100).toFixed(1) + '%';
    $('.vc-big-ring').style.setProperty('--vc-frac', String(frac));
    const bonus = $('.vc-bonus');
    if (!u && view.bonus > 0) { bonus.hidden = false; bonus.textContent = `Includes ${view.bonus.toLocaleString()} bonus credit${view.bonus === 1 ? '' : 's'} from an administrator. Bonus credits do not expire and are used after your allowance.`; }
    else bonus.hidden = true;
    if (Array.isArray(view.recent)) {
      const items = view.recent.filter(e => e.type !== 'spend' || e.amount !== 0).slice(0, 12);
      $('.vc-list').innerHTML = items.length ? items.map(e => {
        const d = describeEntry(e), amt = d.amount > 0 ? '+' + d.amount : d.amount < 0 ? String(d.amount) : '';
        return `<li data-tone="${d.tone}"><span class="vc-dot"></span><div><b>${esc(d.title)}</b><small>${esc(d.detail)} · ${esc(fmtWhen(e.at))}</small></div><em>${esc(amt)}</em></li>`;
      }).join('') : '<li class="vc-empty">No usage in this window yet.</li>';
    }
    paintHow();
    paintCountdown();
  }

  function paintHow() {
    if (!view) return;
    const c = view.costs || {}, cat = Array.isArray(view.catalog) ? view.catalog : [];
    const rows = cat.filter(f => Number.isFinite(c[f.id])).map(f => `<tr><td>${esc(f.label)}</td><td>${c[f.id] === 0 ? 'Free' : c[f.id] + (c[f.id] === 1 ? ' credit' : ' credits')}</td></tr>`).join('');
    $('.vc-how-body').innerHTML = view.unlimited
      ? '<p>Your account is not limited by credits.</p>'
      : `<p>You get <b>${esc(view.allowance)}</b> credits every <b>${esc(view.windowHours || 5)} hours</b>. The timer starts with your first paid request and is kept on Viora's server, so refreshing, signing out or switching devices does not change it. When it runs out, your allowance refills in full.</p>
         <p>Each answer is charged once when it starts. If it fails or you stop it before any answer arrives, the credits come back automatically. When you run out, your chat history stays available; new AI requests wait for the reset.</p>
         ${rows ? `<table class="vc-costs"><tbody>${rows}</tbody></table><p class="vc-fine">Add-ons are added to the assistant's price.</p>` : ''}`;
  }

  function setView(next, serverTime) {
    view = { ...(view || {}), ...next };
    if (serverTime) { const t = Date.parse(serverTime); if (Number.isFinite(t)) skew = t - Date.now(); }
    paint();
    clearTimeout(resetWatch);
    const ms = remainingMs();
    if (ms !== null && ms > 0 && ms < 2 ** 31) resetWatch = setTimeout(() => refresh(), ms + 600);
  }

  async function refresh() {
    if (inflight) return inflight;
    lastFetch = Date.now();
    inflight = (async () => {
      try {
        const r = await rawFetch(api + '/api/credits', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
        if (r.status === 401) { onSignedOut(); return; }
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const data = await r.json();
        setView(data, data.serverTime);
        if (!data.emergency) view.emergency = false;
        window.VioraSaved?.save('credits', view);
        const note = $('.vc-error'); note.hidden = !data.emergency; note.textContent = data.emergency ? TEMPORARY_NOTE : '';
        if (!data.enabled && data.unlimited) wrap.dataset.disabled = 'true'; else delete wrap.dataset.disabled;
      } catch {
        const err = $('.vc-error'); err.hidden = false;
        if (!view) {
          /* Nothing to show at all: show the temporary balance instead of "…". The server counts what is really spent. */
          setView({ remaining: 50, total: 50, used: 0, unlimited: false, emergency: true });
          window.VioraSaved?.save('credits', view);
          err.textContent = TEMPORARY_NOTE;
          return;
        }
        const saved = window.VioraSaved?.read('credits');
        err.textContent = 'Could not refresh your credits. ' + (saved ? 'Showing the balance saved ' + window.VioraSaved.when(saved) + '.' : 'Showing the last known balance.');
      } finally { inflight = null; }
    })();
    return inflight;
  }
  const refreshSoon = (ms = 700) => { clearTimeout(refreshTimer); refreshTimer = setTimeout(refresh, ms); };

  function open(show = panel.hidden) {
    panel.hidden = !show; btn.setAttribute('aria-expanded', String(show)); wrap.classList.toggle('open', show);
    if (show) { refresh(); clearInterval(tick); tick = setInterval(paintCountdown, 1000); $('.vc-close').focus({ preventScroll: true }); }
    else { clearInterval(tick); tick = setInterval(paintCountdown, 15000); }
  }
  btn.addEventListener('click', () => open());
  $('.vc-close').addEventListener('click', () => { open(false); btn.focus(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) { open(false); btn.focus(); } });
  document.addEventListener('pointerdown', e => { if (!panel.hidden && !wrap.contains(e.target)) open(false); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  window.addEventListener('focus', () => { if (Date.now() - lastFetch > 10e3) refresh(); });
  window.addEventListener('viora:reply-done', () => refreshSoon(900));
  window.addEventListener('viora:credits-refresh', () => refreshSoon(50));
  pollTimer = setInterval(() => { if (document.visibilityState === 'visible') refresh(); }, 60e3);
  tick = setInterval(paintCountdown, 15000);

  /* Watch paid AI responses from every feature (chat, Humanizer, Planner, voice) without changing each caller:
     read the new balance from the response header, and refresh after a refusal or failure. */
  const rawFetch = window.fetch.bind(window);
  if (!window.__vioraCreditFetch) {
    window.__vioraCreditFetch = true;
    window.fetch = async function (input, init) {
      const url = typeof input === 'string' ? input : input?.url || '';
      const watched = url.startsWith(api) && PAID_PATH.test(url.slice(api.length));
      const res = await rawFetch(input, init);
      if (!watched) return res;
      try {
        const h = res.headers.get('X-Viora-Credits');
        if (h) { setView(mergeHeader(view, JSON.parse(h))); window.VioraSaved?.save('credits', view); }
        if (res.status === 402) {
          res.clone().json().then(d => {
            if (d?.credits) setView(d.credits, d.credits.serverTime);
            ctl.notice(d?.error);
          }).catch(() => {});
        } else if (!res.ok) refreshSoon(400);
      } catch {}
      return res;
    };
  }

  const ctl = {
    refresh, refreshSoon, open: () => open(true), close: () => open(false), get view() { return view; },
    /** A short explanation for an out-of-credits refusal, with the reset time. */
    outOfCreditsMessage(detail = '') {
      const ms = remainingMs();
      const when = ms !== null && ms > 0 ? ` Your allowance refills in ${formatCountdown(ms)} (at ${fmtTime(view.resetAt)}).` : '';
      return (detail && /credit/i.test(detail) ? detail.replace(/\.?$/, '.') : 'You are out of credits.') + when + ' Your chat history is still available. Tap the credit circle for details.';
    },
    notice(detail) {
      wrap.classList.remove('vc-pulse'); void wrap.offsetWidth; wrap.classList.add('vc-pulse');
      if (detail) btn.title = detail;
    }
  };
  window.VioraCredits = ctl;
  window.addEventListener('online', () => refreshSoon(50));
  const saved = window.VioraSaved?.read('credits');
  if (saved?.data) view = { ...saved.data, resetAt: Date.parse(saved.data.resetAt) > Date.now() ? saved.data.resetAt : null };
  paint();
  refresh();
  return ctl;
}

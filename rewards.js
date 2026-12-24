/* Viora Rewards page. The server (viora-auth /api/rewards) is the only source of truth for points, streaks and the claim:
   this page reads that state and displays it. The only things it can send are "show me my state", "I saw the notification"
   and "claim my reward", and the server checks each against the stored balance. */
import { ic } from './assets/x/ic.js';
import { vioraTimeZone, flameSvg, weekStrip, msUntilLocalMidnight, formatLeft, fmtNum, fmtDate, streakIncreased, GOAL } from './assets/x/rewards-core.js';

const API = 'https://viora-auth-website.onrender.com';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const tz = vioraTimeZone();
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let token = '';
try { token = JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch {}
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} }
};

async function api(path, method = 'GET') {
  const r = await fetch(API + path + (path.includes('?') ? '&' : '?') + 'tz=' + encodeURIComponent(tz), {
    method, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) }, body: method === 'POST' ? JSON.stringify({ tz }) : undefined
  }).catch(e => { if (e.name === 'AbortError') throw e; throw new Error('Can’t reach Viora right now. Check your connection and try again in a moment.'); });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = 'login.html'; throw new Error('signed out'); }
  if (!r.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: r.status, code: data.code, data });
  return data;
}

let view = null, shownPoints = 0, countRaf = 0, resetTimer = 0, claiming = false;

/* ---------- small effects ---------- */
function countUp(el, from, to) {
  cancelAnimationFrame(countRaf);
  el.classList.remove('rw-skel');
  if (reduced || from === to) { el.textContent = fmtNum(to); shownPoints = to; return; }
  const start = performance.now(), dur = Math.min(1400, 500 + Math.abs(to - from) * 2);
  const step = now => {
    const t = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - t, 3);
    el.textContent = fmtNum(from + (to - from) * e);
    if (t < 1) countRaf = requestAnimationFrame(step); else shownPoints = to;
  };
  countRaf = requestAnimationFrame(step);
}
function confetti() {
  if (reduced) return;
  const colors = ['#8b6bff', '#f28a45', '#ffd27a', '#c06bd8', '#5fcfa8', '#6cb8ff'];
  for (let i = 0; i < 90; i++) {
    const c = document.createElement('i');
    c.className = 'rw-confetti';
    c.style.cssText = `left:${Math.random() * 100}vw;background:${colors[i % colors.length]};--dx:${(Math.random() - .5) * 240}px;--r:${Math.random() * 900 - 450}deg;--t:${1.8 + Math.random() * 1.8}s;animation-delay:${Math.random() * .5}s;border-radius:${Math.random() > .5 ? '50%' : '2px'}`;
    document.body.append(c); setTimeout(() => c.remove(), 4200);
  }
}
let toastTimer;
function notify(message, ok = false) {
  const box = $('#rw-error');
  box.textContent = message; box.hidden = !message; box.classList.toggle('ok', ok);
  clearTimeout(toastTimer); if (message) toastTimer = setTimeout(() => { box.hidden = true; }, 7000);
}

/* ---------- rendering ---------- */
function render(v, { celebrate = false } = {}) {
  const prev = view; view = v;
  countUp($('#rw-points'), prev ? shownPoints : 0, v.points);
  const pct = Math.min(100, v.progress * 100);
  $('#rw-fill').style.width = pct.toFixed(2) + '%';
  $('#rw-track').setAttribute('aria-valuenow', String(v.points));
  $('#rw-pct').textContent = (pct >= 10 || pct === 0 ? Math.floor(pct) : pct.toFixed(1)) + '%';
  $('#rw-left').textContent = fmtNum(v.remaining);

  /* streak */
  const live = v.streak > 0;
  $('#rw-flame').innerHTML = flameSvg(live ? 'live' : 'cold');
  $('#rw-streak').textContent = String(v.streak);
  $('#rw-streak-unit').textContent = v.streak === 1 ? 'day in a row' : 'days in a row';
  $('#rw-longest').textContent = v.longestStreak + (v.longestStreak === 1 ? ' day' : ' days');
  $('#rw-risk').hidden = !v.streakAtRisk;
  const seenRaw = store.get('viora_rw_streak'), seen = seenRaw === null ? null : Number(seenRaw);
  if (seen !== null && streakIncreased(seen, v.streak) || celebrate) {
    const n = $('#rw-streak-num'), f = $('#rw-flame .rw-flame');
    n.classList.remove('bump'); void n.offsetWidth; n.classList.add('bump');
    if (f) { f.classList.remove('live'); void f.offsetWidth; f.classList.add('pop'); }
  }
  store.set('viora_rw_streak', String(v.streak));
  $('#rw-week').innerHTML = weekStrip(v.today, v.recent).map(d =>
    `<div class="rw-day${d.earned ? ' on' : ''}${d.today ? ' today' : ''}"><span class="rw-dot">${d.earned ? ic('check') : ''}</span><span>${d.today ? 'Today' : d.label}</span></div>`).join('');
  $$('[data-flame]').forEach(e => { e.innerHTML = flameSvg(live ? 'live' : 'cold'); });
  const chip = $('#rw-streak-chip'); if (chip) { chip.hidden = v.streak < 1; chip.querySelector('b').textContent = String(v.streak); }

  /* daily status */
  const daily = $('#rw-daily'), done = v.earnedToday;
  daily.classList.toggle('done', done);
  $('#rw-status-ico').innerHTML = done ? ic('check') : ic('bolt');
  $('#rw-daily-title').textContent = done ? "Today's 10 points are earned" : "Today's 10 points are waiting";
  $('#rw-daily-sub').textContent = done ? 'Nice. Come back tomorrow to keep your streak going.' : 'Get an answer from Viora today to earn +10 points.';
  $('#rw-cta').hidden = done;
  tickReset();
  renderExtras(v);

  /* reward card */
  const card = $('#rw-reward'), btn = $('#rw-claim'), note = $('#rw-claim-note');
  card.classList.toggle('claimed', v.claimed);
  $('#rw-lock').innerHTML = v.claimed ? ic('check') : v.canClaim ? ic('sparkle') : ic('lock');
  btn.classList.toggle('ready', v.canClaim && !claiming);
  if (v.claimed) {
    $('#rw-reward-title').textContent = 'Free year claimed';
    $('#rw-reward-text').textContent = 'Your Viora Membership is active. Thanks for being here every day.';
    btn.disabled = true; btn.textContent = 'Membership claimed';
    const until = v.claim && fmtDate(v.claim.until);
    note.textContent = until ? 'Active until ' + until : '';
  } else if (v.canClaim) {
    $('#rw-reward-title').textContent = '1 free year of Viora Membership';
    $('#rw-reward-text').textContent = 'You did it. 10,000 points unlocks 12 months of Viora Membership. Claim it below.';
    btn.disabled = claiming; btn.textContent = claiming ? 'Activating…' : v.claimPending ? 'Finish claiming' : 'Claim Free Membership';
    note.textContent = '12 months, starting now';
  } else {
    $('#rw-reward-title').textContent = '1 free year of Viora Membership';
    $('#rw-reward-text').textContent = 'Reach 10,000 points and Viora Membership is on us for 12 months. No card, no catch.';
    btn.disabled = true; btn.textContent = 'Reach 10,000 points to unlock';
    note.textContent = fmtNum(v.remaining) + ' points to go (about ' + fmtNum(v.daysToGoal) + ' days)';
  }
}

/* ---------- missions, invite link, bonus history ---------- */
const make = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
function missionRow(m) {
  const li = make('li', m.done ? 'done' : ''), tick = make('span', 'rw-tick'), copy = make('div');
  if (m.done) tick.innerHTML = ic('check');
  copy.append(make('b', '', m.title), make('span', '', m.done ? 'Done' : m.target > 1 ? `${m.progress} of ${m.target} · ${m.hint}` : m.hint));
  li.append(tick, copy, make('em', '', '+' + m.points));
  return li;
}
function renderExtras(v) {
  const missions = v.missions || [];
  $('#rw-missions').hidden = !missions.length;
  $('#rw-daily-missions').replaceChildren(...missions.filter(m => m.kind === 'daily').map(missionRow));
  $('#rw-once-missions').replaceChildren(...missions.filter(m => m.kind === 'once').map(missionRow));
  const r = v.referral;
  $('#rw-invite').hidden = !r?.code;
  if (r?.code) {
    $('#rw-invite-link').value = new URL('signup.html?ref=' + r.code, location.href).href;
    $('#rw-invite-text').textContent = `When a friend signs up with your link, you both get +${r.points} points.`;
    $('#rw-invite-count').textContent = r.count >= r.cap ? `You reached the limit of ${r.cap} invite rewards.` : `${r.count} ${r.count === 1 ? 'friend has' : 'friends have'} joined. Up to ${r.cap} invites earn points.`;
  }
  const ledger = v.ledger || [];
  $('#rw-recent').hidden = !ledger.length;
  $('#rw-ledger').replaceChildren(...ledger.map(e => { const li = make('li'); li.append(make('span', '', e.why), make('em', '', (e.points > 0 ? '+' : '') + fmtNum(e.points))); return li; }));
}
async function copyInvite() {
  const box = $('#rw-invite-link'), btn = $('#rw-invite-copy');
  try { await navigator.clipboard.writeText(box.value); btn.textContent = 'Copied'; }
  catch { box.select(); btn.textContent = 'Press Ctrl+C to copy'; }
  setTimeout(() => { btn.textContent = 'Copy link'; }, 2500);
}

/** Counts down to the next local midnight, when the next 10 points can be earned. */
function tickReset() {
  clearTimeout(resetTimer);
  const el = $('#rw-reset'); if (!el) return;
  const left = msUntilLocalMidnight();
  el.textContent = view && !view.earnedToday ? 'available now' : formatLeft(left);
  resetTimer = setTimeout(() => { if (msUntilLocalMidnight() < 1500) load({ quiet: true }); else tickReset(); }, 1000);
}

/* ---------- loading and actions ---------- */
async function load({ quiet = false } = {}) {
  try {
    const v = await api('/api/rewards');
    notify('');
    window.VioraSaved?.save('rewards', v);
    render(v);
    if (v.notice) { api('/api/rewards/ack', 'POST').catch(() => {}); }
    return v;
  } catch (e) {
    const saved = window.VioraSaved?.read('rewards');
    if (!view && saved?.data) {
      render({ ...saved.data, canClaim: false, notice: null });
      notify('Viora cannot be reached. These are your points as saved ' + window.VioraSaved.when(saved) + '.');
      return;
    }
    if (!quiet) { notify(e.message || 'Your rewards could not be loaded. Please try again.'); if (!view) $('#rw-points').textContent = '—'; $('#rw-points').classList.remove('rw-skel'); }
  }
}

async function claim() {
  if (claiming || !view || !view.canClaim) return;
  claiming = true; render(view);
  try {
    const out = await api('/api/rewards/claim', 'POST');
    claiming = false;
    window.VioraSaved?.save('rewards', out.rewards);
    render(out.rewards, { celebrate: true });
    confetti();
    const until = fmtDate(out.plan && out.plan.premiumUntil);
    notify('Your free year of Viora Membership is active' + (until ? ' until ' + until : '') + '.', true);
  } catch (e) {
    claiming = false;
    if (e.data && e.data.rewards) render(e.data.rewards); else render(view);
    notify(e.message);
  }
}

/* ---------- page chrome ---------- */
$$('[data-svg]').forEach(e => e.insertAdjacentHTML('afterbegin', ic(e.dataset.svg)));
const setNav = open => { $('#nav').classList.toggle('open', open); $('#scrim').hidden = !open; $('#open-nav').setAttribute('aria-expanded', String(open)); };
$('#open-nav').onclick = () => setNav(true); $('#scrim').onclick = () => setNav(false);
$('#more-toggle').onclick = () => { const open = $('#more-toggle').getAttribute('aria-expanded') !== 'true'; $('#more-toggle').setAttribute('aria-expanded', String(open)); $('#more-list').hidden = !open; store.set('viora_more_open', open ? '1' : '0'); };
$('#rw-claim').onclick = claim;
$('#rw-invite-copy').onclick = copyInvite;
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') load({ quiet: true }); });
setInterval(() => { if (document.visibilityState === 'visible') load({ quiet: true }); }, 60000);
window.addEventListener('online', () => load({ quiet: true }));

if (!token) { $('#gate').hidden = false; }
else { $('#app').hidden = false; load(); }

/* Viora website — shared script: config, icons, nav/footer, theme, auth */
(() => {
'use strict';

/* ================= CONFIG — edit these ================= */
const VIORA = {
  installUrl: 'install.html',            // dedicated install guide and extension download
  supportUrl: 'https://github.com/Mr-Hacker-2/Viora-Website/issues',
  authApi: 'https://viora-auth-website.onrender.com', // your Google sign-in server (Render)
  year: new Date().getFullYear()
};
window.VIORA = VIORA;

/* ================= icons ================= */
const ICONS = {
  zap:'<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>',
  search:'<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  code:'<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
  pointer:'<path d="M4.04 4.69a.5.5 0 0 1 .65-.65l16 6.5a.5.5 0 0 1-.06.95l-6.12 1.58a2 2 0 0 0-1.44 1.43l-1.58 6.13a.5.5 0 0 1-.95.06z"/>',
  pen:'<path d="M12 20h9"/><path d="M16.38 3.62a1 1 0 0 1 3 3L7.37 18.64a2 2 0 0 1-.86.5l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.85z"/>',
  globe:'<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  at:'<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
  cloud:'<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  book:'<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  file:'<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8M16 13H8M16 17H8"/>',
  db:'<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/><path d="M3 12a9 3 0 0 0 18 0"/>',
  lock:'<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  shield:'<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  moon:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  x:'<path d="M18 6 6 18M6 6l12 12"/>',
  check:'<path d="M20 6 9 17l-5-5"/>',
  arrow:'<path d="M5 12h14m-7-7 7 7-7 7"/>',
  mail:'<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  eye:'<path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0"/><circle cx="12" cy="12" r="3"/>',
  eyeoff:'<path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.53 13.53 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><path d="M2 2l20 20"/>',
  chev:'<path d="m6 9 6 6 6-6"/>',
  terminal:'<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
  mic:'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  image:'<rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  user:'<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  help:'<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/>',
  download:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5M12 15V3"/>',
  spark:'<path d="M12 3l1.9 5.6 5.6 1.9-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9z"/>',
  layers:'<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
  trash:'<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  ext:'<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  bug:'<path d="M8 2l1.9 1.9M16 2l-1.9 1.9"/><path d="M9 7.1V6a3 3 0 0 1 6 0v1.1"/><path d="M12 20a6 6 0 0 1-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3a6 6 0 0 1-6 6zM12 20v-9M6.5 13H2M17.5 13H22M6 18l-3 2M18 18l3 2"/>',
  key:'<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
  clock:'<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>'
};
const sprite = '<svg xmlns="http://www.w3.org/2000/svg" style="display:none">' +
  Object.entries(ICONS).map(([k, v]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${v}</symbol>`).join('') + '</svg>';
document.body.insertAdjacentHTML('afterbegin', sprite);
const ico = (n, c = '') => `<svg class="i ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
document.querySelectorAll('[data-i]').forEach(el => { el.innerHTML = ico(el.dataset.i); el.removeAttribute('data-i'); });
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ================= theme ================= */
const root = document.documentElement;
const savedTheme = (() => { try { return localStorage.getItem('viora_theme'); } catch { return null; } })();
if (window.VioraPrefs) VioraPrefs.apply(); else root.dataset.theme = savedTheme || 'light';
function toggleTheme() {
  const next = root.dataset.theme === 'light' ? 'dark' : 'light';
  if (window.VioraPrefs) VioraPrefs.setTheme(next); else { root.dataset.theme = next; try { localStorage.setItem('viora_theme', next); } catch {} }
}

/* ================= toast ================= */
let toastEl, toastT;
function toast(msg) {
  if (!toastEl) { toastEl = document.createElement('div'); toastEl.className = 'toast'; toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
  toastEl.textContent = msg; toastEl.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), 3200);
}

/* ================= session / auth (Google, via the Viora auth server) ================= */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} }
};
const session = () => LS.get('viora_session', null);
/* An invite link (signup.html?ref=…) is remembered for 30 days, so it survives the trip through Google sign-in. */
(() => { const code = new URLSearchParams(location.search).get('ref'); if (/^[a-f0-9]{10}$/.test(code || '')) LS.set('viora_ref', { code, at: Date.now() }); })();
const invite = () => { const r = LS.get('viora_ref', null); return r && Date.now() - r.at < 30 * 864e5 ? r.code : ''; };
const Auth = {
  /** Google sign-in is independent of the email/password box: Google tells the server which account this is. */
  googleUrl(mode, termsAccepted = false) {
    const url = new URL(VIORA.authApi + '/auth/google');
    url.searchParams.set('site', '1'); url.searchParams.set('mode', mode === 'signup' ? 'signup' : 'signin');
    if (mode === 'signup' && termsAccepted) url.searchParams.set('terms', '1');
    if (mode === 'signup' && invite()) url.searchParams.set('ref', invite());
    return url.href;
  },
  /** Email + password sign-up or sign-in. The server stores only a salted hash of the password. */
  async password(mode, { email, password, name, terms }) {
    let r;
    try {
      r = await fetch(VIORA.authApi + (mode === 'signup' ? '/api/auth/signup' : '/api/auth/login'), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(mode === 'signup' ? { email, password, name, terms: !!terms, ref: invite() || undefined } : { email, password })
      });
    } catch { throw new Error('Could not reach the Viora server. It may be waking up, so try again in 30 seconds.'); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.token) throw new Error(d.error || 'Something went wrong. Please try again.');
    return d;
  },
  /** The account record in Backblaze (via the auth server): the sign-up questions plus this person's saved answers. */
  async profile(token, answers) {
    let r;
    try {
      r = await fetch(VIORA.authApi + '/api/profile', {
        method: answers ? 'POST' : 'GET',
        headers: { Authorization: 'Bearer ' + token, ...(answers ? { 'Content-Type': 'application/json' } : {}) },
        body: answers ? JSON.stringify({ answers }) : undefined
      });
    } catch { throw Object.assign(new Error('Could not reach the Viora server. It may be waking up, so try again in 30 seconds.'), { status: 0 }); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong. Please try again.'), { status: r.status });
    return d;
  },
  /** Ask the server to confirm the token, and trust ITS answer, not the URL. */
  async finish(token, provider = 'google') {
    let r;
    try { r = await fetch(VIORA.authApi + '/api/verify', { headers: { Authorization: 'Bearer ' + token } }); }
    catch { throw new Error('Could not reach the sign-in server. It may be waking up, so try again in 30 seconds.'); }
    if (!r.ok) throw new Error('That sign-in could not be verified. Please try again.');
    const d = await r.json();
    const s = { email: d.email, name: d.name || '', picture: d.picture || '', pictureBase: d.pictureBase || d.picture || '', bio: typeof d.bio === 'string' ? d.bio : '', pictureRemoved: !!d.pictureRemoved, token, provider, at: Date.now() };
    LS.set('viora_session', s); LS.del('viora_ref'); return s;
  },
  signOut() { LS.del('viora_session'); }
};
window.VioraAuth = Auth; window.vtoast = toast; window.vicon = ico;

/* ================= header / footer ================= */
const page = document.body.dataset.page || '';
const s = session();
const header = $('#site-header');
if (header) {
  header.className = 'site-header';
  header.innerHTML = `<div class="wrap nav">
    <a class="brand" href="index.html" aria-label="Viora home"><img src="assets/mark.png" alt="" width="30" height="30">Viora</a>
    <nav class="nav-links" id="nav-links" aria-label="Main">
      <a href="app.html">Open app</a>
      <a href="index.html#extension">Viora Extension</a>
      <a href="index.html#assistants">Assistants</a>
      <a href="index.html#features">Features</a>
      <a href="index.html#how">How it works</a>
      <a href="help.html"${page === 'help' ? ' aria-current="page"' : ''}>Help</a>
    </nav>
    <div class="nav-right">
      <button class="icon-btn" id="theme-btn" type="button" aria-label="Toggle theme">${ico('moon', 't-moon')}${ico('sun', 't-sun')}</button>
      ${s ? `<a class="btn btn-ghost hide-sm" href="account.html">${ico('user')}Account</a>` : `<a class="btn btn-ghost hide-sm" href="login.html">Log in</a>`}
      ${s ? `<a class="btn btn-primary" href="app.html">Open app</a>` : `<a class="btn btn-primary" href="${VIORA.installUrl}" target="_blank" rel="noopener noreferrer">${ico('download')}Get Viora</a>`}
      <button class="icon-btn burger" id="burger" type="button" aria-label="Menu" aria-expanded="false">${ico('menu')}</button>
    </div>
  </div>`;
  $('#theme-btn').onclick = toggleTheme;
  $('#burger').onclick = e => { const o = $('#nav-links').classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', o); };
  $$('#nav-links a').forEach(a => a.addEventListener('click', () => $('#nav-links').classList.remove('open')));
  const onScroll = () => header.classList.toggle('scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
}
const footer = $('#site-footer');
if (footer) {
  footer.className = 'site-footer';
  footer.innerHTML = `<div class="wrap">
    <div class="f-grid">
      <div class="f-brand"><a class="brand" href="index.html"><img src="assets/mark.png" alt="" width="30" height="30">Viora</a>
        <p>One free AI panel in your browser: chat, research, code, and writing.</p></div>
      <div><h4>Product</h4><a href="index.html#assistants">Assistants</a><a href="index.html#features">Features</a><a href="${VIORA.installUrl}" target="_blank" rel="noopener noreferrer">Install</a><a href="download-site.html">Download website ZIP</a></div>
      <div><h4>Support</h4><a href="help.html">Help center</a><a href="help.html#troubleshooting">Troubleshooting</a><a href="${VIORA.supportUrl}" target="_blank" rel="noopener noreferrer">Report an issue</a><a href="https://github.com/Mr-A-Hacker" target="_blank" rel="noopener noreferrer">github.com/Mr-A-Hacker</a></div>
      <div><h4>Account &amp; legal</h4><a href="login.html">Log in</a><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a></div>
    </div>
    <div class="f-bottom"><span>© ${VIORA.year} Viora. All rights reserved.</span><span>Made for people who live in their browser.</span></div>
  </div>`;
}
if (!$('.aura')) document.body.insertAdjacentHTML('afterbegin', '<div class="aura" aria-hidden="true"><div class="grid-bg"></div></div>');

/* ================= reveal on scroll ================= */
const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: .12 }) : null;
$$('.rv').forEach(el => io ? io.observe(el) : el.classList.add('in'));

/* ================= page: login ================= */
if (page === 'login') {
  const err = $('#auth-err'), btn = $('#google'), email = $('#auth-email'), consent = $('#auth-consent');
  const mode = () => document.body.dataset.mode === 'signup' ? 'signup' : 'signin';
  const label = () => mode() === 'signup' ? 'Create account with Google' : 'Continue with Google';
  const fail = msg => { err.textContent = msg; err.classList.add('show'); btn.dataset.busy = 'false'; btn.disabled = mode() === 'signup' && !consent.checked; btn.lastChild.textContent = label(); resetPw(); };
  const pwBtn = $('#pw-submit'), pwForm = $('#pw-form'), pass = $('#auth-pass');
  const pwLabel = () => mode() === 'signup' ? 'Create account with email' : 'Sign in with email';
  function resetPw() { if (!pwBtn) return; pwBtn.disabled = mode() === 'signup' && !consent.checked; pwBtn.textContent = pwLabel(); }
  const hp = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  history.replaceState(null, '', location.pathname);

  const friendlyError = code => {
    if (code === 'account_not_found') {
      document.body.dataset.mode = 'signup'; $('#auth-signin').setAttribute('aria-pressed', 'false'); $('#auth-signup').setAttribute('aria-pressed', 'true');
      $('#auth-title').textContent = 'Create your Viora account';
      $('#auth-sub').textContent = 'Create your account with Google, or with an email and password, then answer 5 quick questions so Viora can tailor your experience.';
      $('#auth-consent-wrap').hidden = false;
      email.value = email.value || query.get('email') || '';
      btn.lastChild.textContent = 'Create account with Google';
      const message = "We couldn't find an account with this email. Let's create one!";
      err.textContent = message; err.classList.add('show'); btn.disabled = !consent.checked;
      return true;
    }
    return false;
  };

  // Where to go once signed in: the app, or the Labs or Plugins page the visitor was sent here from (those same-site paths only).
  const afterLogin = () => { try { const n = sessionStorage.getItem('viora_next'); sessionStorage.removeItem('viora_next'); if (n && /^\/(?:labs\/[a-z0-9-]+|plugins(?:\/[a-z0-9-]+)?)\/?$/.test(n)) return n; } catch {} return 'app.html'; };

  // After Google: accounts that have not answered the 5 questions yet see the popup. Answers are saved to Backblaze by the auth server.
  async function finishLogin(sess) {
    btn.disabled = true; btn.dataset.busy = 'true'; btn.lastChild.textContent = 'Setting up your account…';
    let p;
    try { p = await Auth.profile(sess.token); }
    catch (ex) {
      if (ex.status === 401) { Auth.signOut(); return fail('Your sign-in expired. Please sign in again.'); }
      if (ex.status === 503) return location.replace(afterLogin()); // the server has no Backblaze keys yet, so there is nowhere to save answers
      return fail(ex.message);
    }
    /* Only ask when the server actually sent questions. An unexpected profile response must never leave the button stuck on
       "Setting up your account…" or stop a signed-in person from reaching the app. */
    if (!p.onboarded && Array.isArray(p.questions) && p.questions.length && window.VioraOnboarding) {
      try { await window.VioraOnboarding.ask(p.questions, a => Auth.profile(sess.token, a)); }
      catch (ex) { console.warn('Sign-up questions could not be shown:', ex && ex.message || ex); }
    }
    location.replace(afterLogin());
  }

  (async () => {
    if (hp.get('error')) {
      if (friendlyError(hp.get('error'))) return;
      const messages = { storage_unavailable: 'Viora could not reach secure account storage. Please try again shortly.', account_suspended: 'This account is currently unavailable. Contact Viora support for help.', unverified_email: 'Google did not verify this email. Please choose a verified Google account.' };
      return fail(messages[hp.get('error')] || (hp.get('error') === 'access_denied' ? 'Google sign-in was cancelled. You can try again any time.' : 'Google sign-in failed. Please try again.'));
    }
    if (hp.get('token')) {
      btn.disabled = true; btn.dataset.busy = 'true'; btn.lastChild.textContent = 'Signing you in…';
      let sess;
      try { sess = await Auth.finish(hp.get('token')); } catch (ex) { return fail(ex.message); }
      finishLogin(sess);
    } else if (s) finishLogin(s);
  })();
  // Google: opens straight away. It never reads or needs the email/password fields.
  btn.onclick = () => {
    if (mode() === 'signup' && !consent.checked) return fail('Please accept the Terms and Privacy Policy to create your account.');
    err.classList.remove('show');
    btn.disabled = true; btn.dataset.busy = 'true'; btn.lastChild.textContent = 'Opening Google…'; location.href = Auth.googleUrl(mode(), consent.checked);
  };
  // Coming back with the Back button restores this page as it was; make the Google button usable again.
  addEventListener('pageshow', event => { if (event.persisted) { btn.dataset.busy = 'false'; btn.disabled = mode() === 'signup' && !consent.checked; btn.lastChild.textContent = label(); } });
  // Email + password: the form submits natively on Enter or on the button, and only ever uses its own fields.
  if (pwForm) pwForm.addEventListener('submit', async event => {
    event.preventDefault();
    const value = email.value.trim().toLowerCase(), secret = pass.value, creating = mode() === 'signup';
    const stop = message => { err.textContent = message; err.classList.add('show'); resetPw(); };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) { email.setAttribute('aria-invalid', 'true'); email.focus(); return stop('Enter a valid email address to continue.'); }
    email.removeAttribute('aria-invalid');
    if (!secret) { pass.focus(); return stop(creating ? 'Choose a password with at least 8 characters.' : 'Enter your password.'); }
    if (creating && secret.length < 8) { pass.focus(); return stop('Use at least 8 characters for your password.'); }
    if (creating && !consent.checked) return stop('Please accept the Terms and Privacy Policy to create your account.');
    err.classList.remove('show'); pwBtn.disabled = true; btn.disabled = true;
    pwBtn.textContent = creating ? 'Creating your account…' : 'Signing you in…';
    let sess;
    try {
      const d = await Auth.password(mode(), { email: value, password: secret, name: ($('#auth-name').value || '').trim(), terms: consent.checked });
      sess = await Auth.finish(d.token, 'password');
    } catch (ex) { btn.disabled = creating && !consent.checked; return stop(ex.message); }
    pass.value = '';
    finishLogin(sess);
  });
}

/* ================= page: account ================= */
if (page === 'account') {
  if (!s) location.replace('login.html');
  else {
    function profileKey(email) { return window.VioraProfile ? VioraProfile.key(email) : 'viora_profile_' + String(email || 'local').toLowerCase(); }
    function readLocalProfile(email) {
      if (window.VioraProfile) return VioraProfile.read(email);
      try { const value = JSON.parse(localStorage.getItem(profileKey(email)) || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; }
      catch { return {}; }
    }
    function isPicture(src) { return /^(?:https:\/\/|data:image\/)/i.test(String(src || '')); }
    function paintAvatar(el, src, fallbackName) {
      if (!el) return;
      el.replaceChildren();
      if (isPicture(src)) {
        const image = document.createElement('img');
        image.src = String(src); image.alt = ''; image.referrerPolicy = 'no-referrer';
        el.appendChild(image);
      } else {
        el.textContent = (String(fallbackName || '').trim()[0] || '?').toUpperCase();
      }
    }
    async function fitProfilePhoto(file) {
      if (!file) throw new Error('Choose a photo first.');
      if (!/^image\/(?:png|jpe?g|webp)$/i.test(file.type || '')) throw new Error('Use a PNG, JPG or WebP photo.');
      if (file.size > 5 * 1024 * 1024) throw new Error('Use a photo smaller than 5 MB.');
      let bitmap;
      try { bitmap = await createImageBitmap(file); }
      catch { throw new Error('That photo could not be read. Try a different file.'); }
      const side = Math.min(bitmap.width, bitmap.height);
      if (!side) { bitmap.close?.(); throw new Error('That photo is empty. Choose another one.'); }
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 384;
      const ctx = canvas.getContext('2d');
      if (!ctx) { bitmap.close?.(); throw new Error('Your browser cannot prepare this photo.'); }
      ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 384, 384);
      bitmap.close?.();
      return canvas.toDataURL('image/webp', 0.82);
    }
    async function uploadProfilePhoto(dataUrl) {
      const match = /^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUrl || '');
      if (!match) return dataUrl;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const ext = match[1] === 'image/png' ? 'png' : match[1] === 'image/jpeg' ? 'jpg' : 'webp';
        const r = await fetch(VIORA.authApi + '/api/community/media', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (s.token || '') },
          body: JSON.stringify({ name: 'profile-photo.' + ext, contentType: match[1], data: match[2], scope: { type: 'icon', id: '' } }),
          signal: controller.signal
        });
        const data = await r.json().catch(() => ({}));
        const url = data?.attachment?.url || data?.url || '';
        return r.ok && /^https:\/\//i.test(url) ? url : dataUrl;
      } catch { return dataUrl; }
      finally { clearTimeout(timer); }
    }
    async function saveAccountProfile(body) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const r = await fetch(VIORA.authApi + '/api/account/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (s.token || '') },
          body: JSON.stringify(body),
          signal: controller.signal
        });
        return { r, data: await r.json().catch(() => ({})) };
      } finally { clearTimeout(timer); }
    }
    const stored = readLocalProfile(s.email);
    const name = s.name || (typeof stored.name === 'string' && stored.name.trim() ? stored.name.trim() : '') || (s.email || 'Account').split('@')[0];
    const av = $('#avatar');
    const nameInput = $('#pf-name'), bioInput = $('#pf-bio'), bioCount = $('#pf-bio-count');
    const photoInput = $('#pf-photo'), photoRemove = $('#pf-photo-remove'), photoPick = $('#pf-photo-pick');
    const previewAvatar = $('#pf-preview-avatar'), previewName = $('#pf-preview-name'), previewBio = $('#pf-preview-bio');
    const profileStatus = $('#pf-status');
    const sessionPhoto = isPicture(s.picture) ? String(s.picture) : '';
    const basePicture = isPicture(s.pictureBase) ? String(s.pictureBase) : sessionPhoto && !sessionPhoto.startsWith('data:') ? sessionPhoto : '';
    const sessionCustom = sessionPhoto && sessionPhoto !== basePicture ? sessionPhoto : '';
    let photo = isPicture(stored.picture) ? String(stored.picture) : sessionCustom;
    let photoChanged = false;
    let photoRemoved = !!(stored.pictureRemoved || s.pictureRemoved);
    if (photoRemoved && !isPicture(stored.picture)) photo = '';
    const hasStoredBio = Object.prototype.hasOwnProperty.call(stored, 'bio') && typeof stored.bio === 'string';
    let bio = hasStoredBio ? stored.bio.slice(0, 280) : typeof s.bio === 'string' ? s.bio.slice(0, 280) : '';
    const setStatus = (message = '', error = false) => { if (!profileStatus) return; profileStatus.textContent = message; profileStatus.style.color = error ? '#ff5d73' : 'var(--muted)'; };
    const updatePhotoControls = () => { if (photoRemove) photoRemove.hidden = !(photo || (!photoRemoved && basePicture)); };
    function updatePreview() {
      const shownName = (nameInput?.value || name || 'Your name').trim() || 'Your name';
      const shownBio = (bioInput?.value || '').trim();
      if (previewName) previewName.textContent = shownName;
      if (previewBio) { previewBio.textContent = shownBio || 'Your bio will show here.'; previewBio.classList.toggle('empty', !shownBio); }
      if (bioCount) bioCount.textContent = (bioInput?.value || '').length + ' / 280';
      paintAvatar(av, photo || (photoRemoved ? '' : basePicture), shownName);
      paintAvatar(previewAvatar, photo || (photoRemoved ? '' : basePicture), shownName);
    }
    if (nameInput) nameInput.value = name;
    if (bioInput) bioInput.value = bio;
    $('#a-name').textContent = name; $('#a-email').textContent = s.email;
    $('#kv-email').textContent = s.email;
    $('#kv-prov').textContent = s.provider === 'password' ? 'Email and password' : 'Google';
    const since = new Date(s.at);
    $('#kv-since').textContent = Number.isNaN(since.getTime()) ? 'Not recorded' : since.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
    $('#signout').onclick = () => { Auth.signOut(); location.href = 'index.html'; };
    updatePhotoControls();
    updatePreview();
    nameInput?.addEventListener('input', updatePreview);
    bioInput?.addEventListener('input', updatePreview);
    photoPick?.addEventListener('click', () => photoInput?.click());
    photoInput?.addEventListener('change', async () => {
      const file = photoInput.files?.[0];
      if (!file) return;
      setStatus('Preparing photo…');
      try {
        photo = await fitProfilePhoto(file);
        photoChanged = true;
        photoRemoved = false;
        updatePhotoControls(); updatePreview();
        setStatus('Photo ready. Save your profile to keep it.');
      } catch (error) { setStatus(error.message || 'That photo could not be used.', true); }
      finally { photoInput.value = ''; }
    });
    photoRemove?.addEventListener('click', () => {
      photo = ''; photoChanged = true; photoRemoved = true;
      updatePhotoControls(); updatePreview();
      setStatus('Photo removed. Save your profile to keep this change.');
    });
    const profileForm = $('#profile-form');
    if (profileForm) profileForm.onsubmit = async e => {
      e.preventDefault();
      const value = nameInput.value.trim();
      const bioValue = (bioInput?.value || '').trim().slice(0, 280);
      if (!value || value.length > 80) { setStatus('Enter a display name between 1 and 80 characters.', true); nameInput.focus(); return; }
      const button = profileForm.querySelector('button[type="submit"]');
      button.disabled = true;
      let photoValue = photo;
      if (photoChanged && photo && photo.startsWith('data:image/')) {
        setStatus('Uploading photo…');
        photoValue = await uploadProfilePhoto(photo);
        photo = photoValue;
        updatePreview();
      }
      if (photoRemoved) photoValue = '';
      const photoIsLocal = photoValue.startsWith('data:image/');
      s.name = value; s.bio = bioValue;
      s.picture = photoRemoved ? '' : (photoValue || '');
      s.pictureRemoved = photoRemoved;
      if (!s.pictureBase && basePicture) s.pictureBase = basePicture;
      let keptLocally = false;
      try {
        keptLocally = window.VioraProfile
          ? VioraProfile.write(s.email, { name: value, bio: bioValue, picture: photoValue || '', pictureRemoved: photoRemoved })
          : (() => { localStorage.setItem(profileKey(s.email), JSON.stringify({ name: value, bio: bioValue, picture: photoValue || '', pictureRemoved: photoRemoved })); return true; })();
      } catch {}
      try { LS.set('viora_session', s); } catch {}
      $('#a-name').textContent = value;
      setStatus('Saving…');
      try {
        const payload = { name: value, bio: bioValue };
        if (photoRemoved) payload.picture = '';
        else if (photoValue && /^https:\/\//.test(photoValue)) payload.picture = photoValue;
        const result = await saveAccountProfile(payload);
        const r = result.r, data = result.data;
        let nameOnly = false;
        if (!r.ok && r.status !== 401) {
          setStatus('Saving name…');
          const retryResult = await saveAccountProfile({ name: value });
          const retry = retryResult.r, retryData = retryResult.data;
          if (!retry.ok) throw new Error(retryData.error || data.error || 'Your profile could not be saved.');
          nameOnly = true;
        } else if (!r.ok) {
          throw new Error(data.error || 'Your profile could not be saved. Sign in again and retry.');
        }
        const bioOnServer = typeof data.bio === 'string' && data.bio === bioValue;
        const pictureOnServer = !Object.prototype.hasOwnProperty.call(payload, 'picture') || data.picture === payload.picture;
        const fullySaved = bioOnServer && pictureOnServer;
        setStatus(nameOnly
          ? keptLocally ? 'Name saved. Your photo and bio are saved in this browser.' : 'Name saved, but this browser could not keep the photo and bio.'
          : !fullySaved ? keptLocally ? 'Name saved. Your photo and bio are saved in this browser.' : 'Name saved, but this browser could not keep the photo and bio.'
          : photoIsLocal ? 'Profile saved. Your new photo stays in this browser.' : keptLocally ? 'Profile saved.' : 'Profile saved, but this browser could not keep a copy.');
      } catch (error) {
        if (keptLocally) setStatus('Saved in this browser only. Your account was not updated.');
        else setStatus(error.message || 'Your profile could not be saved. Try again.', true);
      } finally { button.disabled = false; }
    };
    // Remove a location shared with Viora, on this device and on the account the administrator can see.
    const clearLoc = $('#clear-location');
    if (clearLoc) clearLoc.onclick = async () => {
      LS.del('viora_location'); LS.del('viora_location_declined'); LS.del('viora_weather_cache_v1');
      try {
        const r = await fetch(VIORA.authApi + '/api/location', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (s.token || '') }, body: JSON.stringify({ clear: true }) });
        toast(r.ok ? 'Your shared location was cleared.' : 'Cleared on this device, but the server could not confirm it. Try again in a moment.');
      } catch { toast('Cleared on this device, but Viora could not be reached to clear it on your account. Try again in a moment.'); }
    };
    // If the server no longer accepts this session, sign out instead of showing stale details.
    fetch(VIORA.authApi + '/api/verify', { headers: { Authorization: 'Bearer ' + (s.token || '') } }).then(async r => {
      if (r.status === 401) { Auth.signOut(); location.replace('login.html'); return; }
      if (!r.ok) return;
      const d = await r.json().catch(() => null);
      if (!d) return;
      let changed = false;
      if (typeof d.name === 'string' && d.name && d.name !== s.name) { s.name = d.name; nameInput.value = d.name; changed = true; }
      if (typeof d.bio === 'string' && !hasStoredBio && !bio && d.bio) { bio = d.bio.slice(0, 280); bioInput.value = bio; changed = true; }
      if (typeof d.pictureRemoved === 'boolean' && !('pictureRemoved' in stored)) { photoRemoved = d.pictureRemoved; changed = true; }
      if (typeof d.pictureBase === 'string' && d.pictureBase && !s.pictureBase) s.pictureBase = d.pictureBase;
      if (typeof d.picture === 'string' && d.picture && !photo && !photoRemoved) { photo = d.picture; changed = true; }
      if (typeof d.bio === 'string') s.bio = bio;
      if (typeof d.picture === 'string') s.picture = photoRemoved ? '' : (photo || d.picture);
      s.pictureRemoved = photoRemoved;
      if (d.name) s.name = d.name;
      try { LS.set('viora_session', s); } catch {}
      if (changed) { updatePhotoControls(); updatePreview(); $('#a-name').textContent = s.name || name; }
    }).catch(() => {});
  }
}

/* ================= page: help ================= */
if (page === 'help') {
  const items = $$('details.q'), input = $('#help-search'), empty = $('#help-empty');
  let cat = 'all';
  const apply = () => {
    const q = input.value.trim().toLowerCase(); let n = 0;
    items.forEach(d => {
      const hit = (cat === 'all' || d.dataset.cat === cat) && (!q || d.textContent.toLowerCase().includes(q));
      d.hidden = !hit; if (hit) n++;
      if (q && hit) d.open = n <= 3;
    });
    $$('.group').forEach(g => g.hidden = !$$('details.q:not([hidden])', g).length);
    empty.classList.toggle('show', n === 0);
  };
  input.addEventListener('input', apply);
  $$('.chip').forEach(c => c.onclick = () => { cat = c.dataset.cat; $$('.chip').forEach(x => x.setAttribute('aria-pressed', x === c)); apply(); });
  addEventListener('keydown', e => { if (e.key === '/' && document.activeElement !== input) { e.preventDefault(); input.focus(); } });
  if (location.hash.length > 1) { let id = location.hash.slice(1); try { id = decodeURIComponent(id); } catch {} const t = document.getElementById(id); if (t && t.matches('details.q')) t.open = true; }
  const secs = $$('.help-sec'), links = $$('.toc a');
  const spy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id)); }), { rootMargin: '-30% 0px -60% 0px' });
  secs.forEach(x => spy.observe(x));
}
})();


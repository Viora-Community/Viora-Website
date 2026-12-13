/* Viora's out-of-credits scene. The app calls playCreditSmash() only after the chat backend
   answers HTTP 402. This module never talks to the network and never changes a balance: it is
   a short, self-contained reaction around the real composer. */

const REPEAT_MS = 8000;

let state = null;
let lastStart = 0;

function readJSON(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}
function prefs() {
  const session = readJSON('viora_session') || {};
  const key = 'viora_settings_' + String(session.email || '').toLowerCase();
  return readJSON(key) || {};
}
function reducedMotion() {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches
      || document.documentElement.classList.contains('viora-no-motion')
      || prefs().animations === false;
  } catch { return true; }
}
function soundEnabled() {
  if (reducedMotion()) return false;
  const value = prefs().soundEffects;
  return value !== false;
}
function audioContext() {
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  try { return new AudioCtor(); } catch { return null; }
}
function noiseBuffer(ctx, seconds) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
function playSound(ctx, kind) {
  if (!ctx) return;
  try { if (ctx.state === 'suspended') void ctx.resume(); } catch {}
  const now = ctx.currentTime;
  try {
    if (kind === 'whoosh') {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = noiseBuffer(ctx, .2);
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(360, now);
      filter.frequency.exponentialRampToValueAtTime(1350, now + .16);
      filter.Q.value = .8;
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(.06, now + .04);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .2);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(now);
      src.stop(now + .22);
    } else if (kind === 'smash') {
      const osc = ctx.createOscillator(), og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(92, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + .28);
      og.gain.setValueAtTime(.0001, now);
      og.gain.exponentialRampToValueAtTime(.3, now + .015);
      og.gain.exponentialRampToValueAtTime(.0001, now + .38);
      osc.connect(og).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + .4);

      const crack = ctx.createBufferSource(), cf = ctx.createBiquadFilter(), cg = ctx.createGain();
      crack.buffer = noiseBuffer(ctx, .18);
      cf.type = 'highpass';
      cf.frequency.value = 780;
      cg.gain.setValueAtTime(.0001, now);
      cg.gain.exponentialRampToValueAtTime(.13, now + .008);
      cg.gain.exponentialRampToValueAtTime(.0001, now + .2);
      crack.connect(cf).connect(cg).connect(ctx.destination);
      crack.start(now);
      crack.stop(now + .2);
    } else if (kind === 'land') {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + .12);
      gain.gain.setValueAtTime(.0001, now);
      gain.gain.exponentialRampToValueAtTime(.05, now + .012);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .16);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + .18);
    }
  } catch {}
}

function element(tag, className, html) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html != null) node.innerHTML = html;
  return node;
}

function buildScene(root) {
  const scene = element('div', 'vsmash-scene');
  scene.setAttribute('aria-hidden', 'true');
  const actor = element('div', 'vsmash-actor');
  const hammer = element('div', 'vsmash-hammer');
  hammer.append(element('span', 'vsmash-handle'), element('span', 'vsmash-head'));
  actor.append(hammer);
  const cracks = element('div', 'vsmash-cracks');
  cracks.innerHTML = `
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path pathLength="100" d="M50 52 L38 38 L26 42 L12 30"/>
      <path pathLength="100" d="M50 52 L62 40 L78 44 L92 32"/>
      <path pathLength="100" d="M50 52 L43 70 L29 77 L18 92"/>
      <path pathLength="100" d="M50 52 L58 72 L74 80 L86 94"/>
      <path pathLength="100" d="M50 52 L49 78 L54 96"/>
      <path pathLength="100" d="M38 38 L35 14 M62 40 L68 12 M29 77 L4 84 M74 80 L98 88"/>
    </svg>`;
  const shards = element('div', 'vsmash-shards');
  const impact = element('div', 'vsmash-impact');
  impact.innerHTML = '<span class="vsmash-flash"></span><span class="vsmash-ring"></span><span class="vsmash-particles"></span>';
  scene.append(element('span', 'vsmash-glow'), actor, cracks, shards, impact);
  root.append(scene);
  return { scene, actor, hammer, cracks, shards, impact };
}

function buildCard(root) {
  const card = element('section', 'vsmash-card');
  card.hidden = true;
  card.tabIndex = -1;
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-modal', 'true');
  card.setAttribute('aria-labelledby', 'vsmash-title');
  card.innerHTML = `
    <button class="vsmash-x" type="button" aria-label="Close">
      <svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M5 5l10 10M15 5 5 15"/></svg>
    </button>
    <p class="vsmash-kicker">Credit check</p>
    <h2 id="vsmash-title">Ran out of credits</h2>
    <p class="vsmash-copy">You've used all your Viora AI credits. Buy more with Viora Points, upgrade your plan or wait for the reset.</p>
    <div class="vsmash-actions">
      <a class="vsmash-plans" href="shop.html#credits">Buy credits</a>
      <a class="vsmash-later" href="rewards.html">View membership plans</a>
      <button class="vsmash-later" type="button">Not now</button>
    </div>`;
  root.append(card);
  return card;
}

function position(root) {
  const composer = document.querySelector('#composer');
  const inner = composer && composer.querySelector('.composer-inner');
  if (!composer || !inner) return;
  const cr = composer.getBoundingClientRect();
  const ir = inner.getBoundingClientRect();
  const compact = innerWidth <= 700;
  const actorH = compact ? 168 : 222;
  const actorW = compact ? 176 : 224;
  root.style.setProperty('--vsmash-cx', Math.round(cr.left + cr.width / 2) + 'px');
  root.style.setProperty('--vsmash-top', Math.round(cr.top) + 'px');
  root.style.setProperty('--vsmash-actor-top', Math.max(6, Math.round(ir.top - actorH + 30)) + 'px');
  root.style.setProperty('--vsmash-actor-w', actorW + 'px');
  root.style.setProperty('--vsmash-actor-h', actorH + 'px');
  root.style.setProperty('--vsmash-inner-top', Math.round(ir.top) + 'px');
  root.style.setProperty('--vsmash-impact-y', Math.round(ir.top + ir.height / 2) + 'px');
  root.style.setProperty('--vsmash-inner-left', Math.round(ir.left) + 'px');
  root.style.setProperty('--vsmash-inner-w', Math.round(ir.width) + 'px');
  root.style.setProperty('--vsmash-inner-h', Math.round(ir.height) + 'px');
}

function buildShards(scene, inner) {
  const rect = inner.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const layer = scene.shards;
  layer.replaceChildren();
  const cols = 7, rows = 4;
  const colors = ['var(--ink-2)', 'color-mix(in srgb, var(--ink-2) 82%, var(--accent))', 'var(--raised)'];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const piece = element('i', 'vsmash-shard');
      const w = rect.width / cols, h = rect.height / rows;
      piece.style.left = (col * w) + 'px';
      piece.style.top = (row * h) + 'px';
      piece.style.width = Math.max(4, w - 2) + 'px';
      piece.style.height = Math.max(3, h - 2) + 'px';
      piece.style.background = colors[(row + col) % colors.length];
      piece.style.setProperty('--dx', ((Math.random() - .5) * (110 + col * 22)).toFixed(1) + 'px');
      piece.style.setProperty('--dy', (55 + Math.random() * 155 + row * 16).toFixed(1) + 'px');
      piece.style.setProperty('--rot', ((Math.random() - .5) * 150).toFixed(1) + 'deg');
      piece.style.setProperty('--delay', (Math.random() * .07).toFixed(3) + 's');
      layer.append(piece);
    }
  }
}

function buildParticles(scene) {
  const box = scene.impact.querySelector('.vsmash-particles');
  box.replaceChildren();
  const colors = ['var(--accent)', 'var(--paper)', 'color-mix(in srgb, var(--accent) 55%, #ffd166)'];
  for (let i = 0; i < 20; i++) {
    const angle = (Math.PI * 2 * i) / 20 + Math.random() * .35;
    const distance = 42 + Math.random() * 100;
    const dot = element('i', 'vsmash-particle');
    dot.style.setProperty('--tx', (Math.cos(angle) * distance).toFixed(1) + 'px');
    dot.style.setProperty('--ty', (Math.sin(angle) * distance - 20).toFixed(1) + 'px');
    dot.style.setProperty('--s', (3 + Math.random() * 7).toFixed(1) + 'px');
    dot.style.setProperty('--delay', (Math.random() * .06).toFixed(3) + 's');
    dot.style.background = colors[i % colors.length];
    box.append(dot);
  }
}

export function playCreditSmash({ text = '', reason = '' } = {}) {
  if (state) return false;
  if (Date.now() - lastStart < REPEAT_MS) return false;
  const composer = document.querySelector('#composer');
  const inner = composer && composer.querySelector('.composer-inner');
  if (!composer || !inner) return false;

  lastStart = Date.now();
  const reduce = reducedMotion();
  const root = element('div', 'vsmash');
  root.setAttribute('aria-hidden', 'true');
  if (reduce) root.dataset.reduced = 'true';
  document.body.append(root);
  const scene = reduce ? null : buildScene(root);
  const card = buildCard(root);
  position(root);

  const send = document.getElementById('send');
  const input = document.getElementById('input');
  const previousSend = send ? send.disabled : null;
  if (send) send.disabled = true;

  const current = state = {
    root, scene, card, inner, send, input, previousSend,
    audio: null, reduced: reduce, cardShown: false, disposed: false,
    timers: new Set(), listeners: []
  };
  const add = (target, type, fn, options) => {
    target.addEventListener(type, fn, options);
    current.listeners.push(() => target.removeEventListener(type, fn, options));
  };
  const schedule = (fn, ms) => {
    const id = setTimeout(() => {
      current.timers.delete(id);
      if (state === current && !current.disposed) {
        try { fn(); } catch {}
      }
    }, ms);
    current.timers.add(id);
  };
  current.schedule = schedule;

  position(root);
  add(window, 'resize', () => { if (state === current) position(root); });
  const blockSend = event => {
    if (state !== current || current.cardShown) return;
    if (event.target.closest && event.target.closest('#send')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  add(document, 'click', blockSend, true);
  const blockSubmit = event => {
    if (state !== current || current.cardShown) return;
    if (event.target.closest && event.target.closest('#composer')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  add(document, 'submit', blockSubmit, true);

  if (reduce) {
    schedule(() => showCard(current), 60);
    return true;
  }

  if (soundEnabled()) current.audio = audioContext();

  // The hammer rises from behind the real input, then smashes it.
  requestAnimationFrame(() => {
    if (state !== current || current.disposed) return;
    root.classList.add('is-live');
    root.dataset.phase = 'jump';
    schedule(() => {
      root.dataset.phase = 'hammer';
      playSound(current.audio, 'whoosh');
    }, 660);
    schedule(impact, 1080);
    schedule(() => {
      root.dataset.phase = 'sorry';
    }, 1270);
    schedule(() => {
      root.dataset.phase = 'escape';
    }, 2520);
    schedule(() => disposeStage(current), 4050);
    schedule(() => showCard(current), 4550);
  });

  function impact() {
    if (state !== current || current.disposed) return;
    root.dataset.phase = 'impact';
    scene.cracks.classList.add('is-hit');
    scene.shards.classList.add('is-burst');
    scene.impact.classList.add('is-live');
    buildShards(scene, inner);
    buildParticles(scene);
    inner.classList.add('vsmash-hit');
    const center = document.getElementById('sh-center');
    if (center) {
      center.classList.remove('vsmash-shake');
      void center.offsetWidth;
      center.classList.add('vsmash-shake');
      schedule(() => center.classList.remove('vsmash-shake'), 380);
    }
    playSound(current.audio, 'smash');
  }

  // The app's error path may re-enable the button after this call returns. Keep it locked
  // while the scene runs, and let closeCreditSmash() choose the correct state afterward.
  queueMicrotask(() => { if (state === current && current.send) current.send.disabled = true; });
  root.dataset.reason = String(reason || '').slice(0, 80);
  root.dataset.textLength = String((text || '').length);
  return true;
}

function showCard(current) {
  if (state !== current || current.disposed || current.cardShown) return;
  current.cardShown = true;
  disposeStage(current);
  if (current.inner) current.inner.classList.remove('vsmash-hit');
  const center = document.getElementById('sh-center');
  center?.classList.remove('vsmash-shake');
  current.root.dataset.card = 'true';
  current.root.dataset.phase = 'card';
  current.root.setAttribute('aria-hidden', 'false');
  if (current.send) current.send.disabled = true;
  current.card.hidden = false;
  current.card.focus({ preventScroll: true });
  const onKey = event => {
    if (event.key === 'Escape') { event.preventDefault(); closeCreditSmash(); }
  };
  document.addEventListener('keydown', onKey);
  current.listeners.push(() => document.removeEventListener('keydown', onKey));
  current.card.querySelector('.vsmash-x')?.addEventListener('click', closeCreditSmash);
  current.card.querySelector('button.vsmash-later')?.addEventListener('click', closeCreditSmash);
}

function disposeStage(current) {
  if (current.audio) {
    try { current.audio.close(); } catch {}
    current.audio = null;
  }
  if (current.scene) {
    try { current.scene.scene?.remove(); } catch {}
    current.scene = null;
  }
  if (current.inner) current.inner.classList.remove('vsmash-hit');
  const center = document.getElementById('sh-center');
  center?.classList.remove('vsmash-shake');
}

export function closeCreditSmash() {
  const current = state;
  if (!current) return false;
  state = null;
  current.disposed = true;
  for (const id of current.timers) clearTimeout(id);
  current.timers.clear();
  for (const off of current.listeners) { try { off(); } catch {} }
  current.listeners.length = 0;
  if (current.audio) { try { current.audio.close(); } catch {} current.audio = null; }
  if (current.inner) current.inner.classList.remove('vsmash-hit');
  document.getElementById('sh-center')?.classList.remove('vsmash-shake');
  current.root.remove();
  if (current.send) {
    current.send.disabled = current.input ? !String(current.input.value || '').trim() : current.previousSend === true;
  }
  if (current.input) {
    try { current.input.focus({ preventScroll: true }); } catch {}
  }
  return true;
}

addEventListener('pagehide', () => { if (state) closeCreditSmash(); });

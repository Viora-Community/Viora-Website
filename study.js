/* Viora Study page: make a set of cards from a topic or notes, then flip through it or take a quiz. */
import { esc } from './md.js';
import { ic } from './assets/x/ic.js';

const API = 'https://viora-auth-website.onrender.com';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
let token = '';
try { token = JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch {}
const state = { deck: null, mode: 'cards', queue: [], at: 0, right: 0, missed: [], flipped: false, answered: false, seq: 0 };

async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(API + path, { method, cache: 'no-store', headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
    .catch(() => { throw new Error('Could not reach Viora. Check your connection and try again.'); });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = 'login.html'; throw new Error('signed out'); }
  if (!r.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}
function notice(msg) { const n = $('#notice'); n.textContent = msg || ''; n.hidden = !msg; if (msg) n.scrollIntoView({ block: 'nearest' }); }
const fail = e => { if (e.message !== 'signed out') notice(e.message); };
function shuffle(list) { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

/* ---------- the list and making a set ---------- */
async function loadDecks() {
  const { decks, cost } = await api('/api/study');
  $('#cost').textContent = cost ? `Uses ${cost} credits.` : '';
  $('#decks').innerHTML = decks.length ? decks.map(d => `<a class="deck" href="#/s/${esc(d.id)}"><b>${esc(d.title)}</b><small>${d.count} cards · ${d.known} learned</small></a>`).join('') : '<p class="muted">No study sets yet.</p>';
}
$('#make').onsubmit = async e => {
  e.preventDefault();
  const button = $('#make-btn'), source = $('#source').value.trim();
  if (button.disabled) return;
  if (source.length < 3) { notice('Type a topic or paste your notes first.'); return; }
  notice(''); button.disabled = true; button.textContent = 'Making your cards…';
  try {
    const deck = await api('/api/study', { method: 'POST', body: { source, count: Number($('#count').value), requestId: crypto.randomUUID() } });
    $('#source').value = '';
    location.hash = '#/s/' + deck.id;
  } catch (error) { fail(error); }
  button.disabled = false; button.textContent = 'Make study set';
};
const option = (value, label) => `<option value="${esc(value)}">${esc(label)}</option>`;
$('#from-nb').addEventListener('toggle', async () => {
  if (!$('#from-nb').open || $('#book').options.length > 1) return;
  try { const { notebooks } = await api('/api/notebooks'); $('#book').innerHTML = option('', notebooks.length ? 'Choose a notebook' : 'No notebooks yet') + notebooks.map(n => option(n.id, n.title)).join(''); }
  catch (e) { fail(e); }
});
$('#book').onchange = async () => {
  const id = $('#book').value;
  $('#doc').innerHTML = option('', 'Choose a document');
  if (!id) return;
  try { const { documents } = await api('/api/notebooks/' + id); if ($('#book').value === id) $('#doc').innerHTML += documents.map(d => option(d.id, d.title)).join(''); }
  catch (e) { fail(e); }
};
$('#doc').onchange = async () => {
  const id = $('#doc').value;
  if (!id) return;
  try { const doc = await api('/api/documents/' + id); if ($('#doc').value === id) $('#source').value = String(doc.content || '').slice(0, 20000); }
  catch (e) { fail(e); }
};

/* ---------- studying ---------- */
function begin(cards) {
  Object.assign(state, { queue: shuffle(cards), at: 0, right: 0, missed: [] });
  paint();
}
function paint() {
  const card = state.queue[state.at], finished = !card;
  $('#cards-mode').hidden = finished || state.mode !== 'cards';
  $('#quiz-mode').hidden = finished || state.mode !== 'quiz';
  $('#done').hidden = !finished;
  $('#mode-cards').setAttribute('aria-pressed', String(state.mode === 'cards'));
  $('#mode-quiz').setAttribute('aria-pressed', String(state.mode === 'quiz'));
  if (finished) {
    $('#progress').textContent = '';
    $('#score').textContent = `${state.right} of ${state.queue.length} ${state.mode === 'quiz' ? 'correct' : 'known'}`;
    $('#score-note').textContent = state.missed.length ? 'Go through the missed ones again while they are fresh.' : 'Nothing missed. Nice work.';
    $('#review').hidden = !state.missed.length;
    return;
  }
  $('#progress').textContent = `Card ${state.at + 1} of ${state.queue.length}`;
  if (state.mode === 'cards') { state.flipped = false; face(card); return; }
  state.answered = false;
  $('#question').textContent = card.q;
  $('#feedback').textContent = ''; $('#next').hidden = true;
  /* A card without wrong choices of its own borrows answers from other cards. */
  const others = shuffle(state.deck.cards.filter(c => c.id !== card.id && c.a !== card.a).map(c => c.a));
  const wrong = [...new Set([...card.wrong, ...others])].slice(0, 3);
  const choices = shuffle([card.a, ...wrong]);
  $('#options').innerHTML = choices.map(c => `<button type="button">${esc(c)}</button>`).join('');
  $$('#options button').forEach((b, i) => { b.onclick = () => answer(card, choices[i], b, choices); });
}
function face(card) {
  $('#side').textContent = state.flipped ? 'Answer' : 'Question';
  $('#face').textContent = state.flipped ? card.a : card.q;
  $('#flash').classList.toggle('back-side', state.flipped);
}
$('#flash').onclick = () => {
  state.flipped = !state.flipped; face(state.queue[state.at]);
  const el = $('#flash'); el.classList.remove('turn'); void el.offsetWidth; el.classList.add('turn');
};
function score(card, knew) {
  if (knew) state.right++; else state.missed.push(card);
  card.known = knew;
  api(`/api/study/${state.deck.id}/progress`, { method: 'POST', body: { results: { [card.id]: knew } } }).catch(fail);
}
function mark(knew) { const card = state.queue[state.at]; if (!card) return; score(card, knew); state.at++; paint(); }
$('#knew').onclick = () => mark(true);
$('#missed').onclick = () => mark(false);
function answer(card, choice, button, choices) {
  if (state.answered) return;
  state.answered = true;
  const right = choice === card.a;
  $$('#options button').forEach((b, i) => { b.disabled = true; if (choices[i] === card.a) b.classList.add('right'); });
  if (!right) button.classList.add('wrong');
  $('#feedback').textContent = right ? 'Correct!' : `Not quite. The answer is: ${card.a}`;
  score(card, right);
  $('#next').hidden = false; $('#next').focus();
}
$('#next').onclick = () => { state.at++; paint(); };
$('#review').onclick = () => begin(state.missed);
$('#restart').onclick = () => begin(state.deck.cards);
for (const mode of ['cards', 'quiz']) $('#mode-' + mode).onclick = () => { state.mode = mode; begin(state.deck.cards); };
document.addEventListener('keydown', e => {
  if ($('#cards-mode').hidden || $('#view-deck').hidden || /INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName)) return;
  if (e.key === ' ') { e.preventDefault(); $('#flash').click(); }
  if (e.key === 'ArrowRight') mark(true);
  if (e.key === 'ArrowLeft') mark(false);
});
$('#delete').onclick = () => {
  const d = $('#confirm-dlg'), id = state.deck.id;
  d.returnValue = ''; d.showModal();
  d.addEventListener('close', async () => {
    if (d.returnValue !== 'yes') return;
    try { await api('/api/study/' + id, { method: 'DELETE' }); location.hash = '#/'; } catch (e) { fail(e); }
  }, { once: true });
};

/* ---------- pages (#/ and #/s/<set>) ---------- */
function setNav(open) { $('#nav').classList.toggle('open', open); $('#scrim').hidden = !open; $('#open-nav').setAttribute('aria-expanded', open); }
async function route() {
  const seq = ++state.seq, [, page = '', id = ''] = location.hash.split('/');
  const study = page === 's' && !!id;
  notice(''); setNav(false); window.scrollTo(0, 0);
  $('#view-home').hidden = study; $('#view-deck').hidden = true;
  try {
    if (!study) { await loadDecks(); return; }
    const deck = await api('/api/study/' + encodeURIComponent(id));
    if (seq !== state.seq) return;
    state.deck = deck; state.mode = 'cards';
    $('#deck-title').textContent = deck.title;
    $('#view-deck').hidden = false;
    begin(deck.cards);
  } catch (e) { if (seq === state.seq) fail(e); }
}

/* ---------- boot ---------- */
$$('[data-svg]').forEach(e => e.insertAdjacentHTML('afterbegin', ic(e.dataset.svg)));
$('#open-nav').onclick = () => setNav(true); $('#scrim').onclick = () => setNav(false);
if (!token) $('#gate').hidden = false;
else {
  $('#app').hidden = false;
  try { const text = sessionStorage.getItem('viora_study_prefill'); sessionStorage.removeItem('viora_study_prefill'); if (text) $('#source').value = text; } catch {}
  window.addEventListener('hashchange', route);
  route();
}

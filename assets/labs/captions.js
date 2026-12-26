/* Video Captions page. The video stays on the device: only short pieces of its audio are sent to Viora. */
import { RATE, splitSpeech, encodeWav, toSrt, toVtt, stamp } from './captions-core.js';

const API = 'https://viora-auth-website.onrender.com';
const MAX_BYTES = 300 * 1024 * 1024, MAX_SECONDS = 30 * 60;
const $ = id => document.getElementById(id);
const show = (id, on) => { $(id).hidden = !on; };
const session = () => { try { const s = JSON.parse(localStorage.getItem('viora_session') || 'null'); return s && s.token ? s : null; } catch { return null; } };
let cues = [], ctl = null, videoUrl = '', trackUrl = '', name = 'captions';

const say = text => { $('cc-status').textContent = text; show('cc-status', !!text); };
const fail = text => { $('cc-error').textContent = text; show('cc-error', !!text); };

async function readAudio(file) {
  const Ctx = window.AudioContext || window.webkitAudioContext, ac = new Ctx();
  let decoded;
  try { decoded = await ac.decodeAudioData(await file.arrayBuffer()); }
  catch { throw new Error('This browser could not read the sound in that file. Try an MP4 or WebM with an audio track.'); }
  finally { ac.close(); }
  if (decoded.duration > MAX_SECONDS) throw new Error('Videos can be up to 30 minutes long.');
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(decoded.duration * RATE)), RATE), src = off.createBufferSource();
  src.buffer = decoded; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}

const wait = (ms, signal) => new Promise((ok, no) => { const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); no(new DOMException('', 'AbortError')); }, { once: true }); });

async function transcribe(job, wav, signal) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(API + '/api/captions?job=' + job, { method: 'POST', headers: { Authorization: 'Bearer ' + session()?.token, 'Content-Type': 'audio/wav' }, body: wav, signal });
    let data = {}; try { data = await res.json(); } catch { /* not JSON */ }
    if (res.ok) return String(data.text || '').trim();
    if (attempt < 3 && [429, 502, 503, 504].includes(res.status) && data.code !== 'disabled' && data.code !== 'not_configured') { await wait(res.status === 429 ? 15000 : 3000, signal); continue; }
    throw new Error(data.error || (res.status === 404 ? 'Captions are not switched on for this server yet.' : 'Captioning failed. Please try again.'));
  }
}

function paint() {
  const list = $('cc-list'); list.textContent = '';
  cues.forEach((cue, i) => {
    const li = document.createElement('li'), time = document.createElement('button'), input = document.createElement('input');
    time.type = 'button'; time.textContent = stamp(cue.start).slice(3, 8); time.setAttribute('aria-label', 'Play from ' + time.textContent);
    time.onclick = () => { $('cc-video').currentTime = cue.start; $('cc-video').play(); };
    input.value = cue.text; input.setAttribute('aria-label', 'Caption ' + (i + 1));
    input.oninput = () => { cue.text = input.value; preview(); };
    li.append(time, input); list.append(li);
  });
  show('cc-result', cues.length > 0); preview();
}
function preview() {
  const video = $('cc-video'); video.querySelectorAll('track').forEach(t => t.remove());
  if (trackUrl) URL.revokeObjectURL(trackUrl);
  trackUrl = URL.createObjectURL(new Blob([toVtt(cues)], { type: 'text/vtt' }));
  const track = document.createElement('track'); track.kind = 'captions'; track.label = 'Captions'; track.default = true; track.src = trackUrl;
  video.append(track); if (video.textTracks[video.textTracks.length - 1]) video.textTracks[video.textTracks.length - 1].mode = 'showing';
}
function download(text, ext) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })), a = document.createElement('a');
  a.href = url; a.download = name + '.' + ext; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function run(file) {
  if (ctl) ctl.abort();
  const mine = ctl = new AbortController();
  fail(''); cues = []; paint();
  if (file.size > MAX_BYTES) return fail('Videos can be up to 300 MB.');
  name = file.name.replace(/\.[^.]+$/, '') || 'captions';
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = URL.createObjectURL(file); $('cc-video').src = videoUrl; show('cc-video', true); show('cc-cancel', true);
  try {
    say('Reading the sound…');
    const audio = await readAudio(file), pieces = splitSpeech(audio);
    if (!pieces.length) throw new Error('No speech was found in that video.');
    const job = crypto.randomUUID().replace(/-/g, '').slice(0, 24);
    for (let i = 0; i < pieces.length; i++) {
      if (mine.signal.aborted) return;
      say(`Listening… ${Math.round(i / pieces.length * 100)}%`);
      const p = pieces[i], text = await transcribe(job, encodeWav(audio.subarray(Math.floor(p.start * RATE), Math.ceil(p.end * RATE))), mine.signal);
      if (mine !== ctl) return;
      if (text) { cues.push({ ...p, text }); paint(); }
    }
    say(cues.length ? 'Done. Check the words, then download.' : 'No speech was found in that video.');
  } catch (e) {
    if (mine !== ctl) return;
    if (e.name === 'AbortError') say('Stopped.' + (cues.length ? ' The captions so far are below.' : ''));
    else { say(''); fail(e.message || 'Captioning failed.'); }
  } finally { if (mine === ctl) show('cc-cancel', false); }
}

$('cc-file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) run(f); };
$('cc-cancel').onclick = () => ctl?.abort();
$('cc-srt').onclick = () => download(toSrt(cues), 'srt');
$('cc-vtt').onclick = () => download(toVtt(cues), 'vtt');
$('cc-signin').onclick = () => { try { sessionStorage.setItem('viora_next', '/labs/captions'); } catch { /* they land in the app */ } location.href = '/login.html'; };
show(session() ? 'cc-studio' : 'cc-gate', true);

// Face sign-in: Settings > Security (app.html) and "Sign in with your face" (login.html).
// The camera and the face model stay in this browser. Only a numeric face template is sent to Viora, never a picture.
// The model files are self-hosted in assets/vendor/face and loaded only when the camera is actually used.

const STORE = 'viora_face'; // { email, deviceId, deviceKey } for this browser
export const remembered = () => { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } };
const remember = value => { try { value ? localStorage.setItem(STORE, JSON.stringify(value)) : localStorage.removeItem(STORE); return true; } catch { return false; } };
export const supported = () => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof HTMLDialogElement !== 'undefined';

/** Where the nose sits between the two edges of the jaw: 0.5 is facing the camera, far from it is a turned head. */
export const headTurn = points => (points[30].x - points[0].x) / (points[16].x - points[0].x) - 0.5;
export const facingCamera = points => Math.abs(headTurn(points)) < 0.09;
export const turnedAway = points => Math.abs(headTurn(points)) > 0.17;

let loading = null;
function model() {
  return (loading ||= (async () => {
    const faceapi = await import('../vendor/face/face-api.esm.js');
    const from = new URL('../vendor/face', import.meta.url).href;
    await Promise.all([faceapi.nets.tinyFaceDetector, faceapi.nets.faceLandmark68Net, faceapi.nets.faceRecognitionNet].map(net => net.loadFromUri(from)));
    return faceapi;
  })().catch(error => { loading = null; throw new Error('Face recognition could not load. Check your connection and try again.', { cause: error }); }));
}

function cameraProblem(error) {
  if (error.name === 'NotAllowedError') return new Error('Camera access was blocked. Allow the camera for this site, then try again.');
  if (error.name === 'NotFoundError') return new Error('No camera was found on this device.');
  if (error.name === 'NotReadableError') return new Error('The camera is being used by another app.');
  return error;
}

/** Opens the camera, asks for a head turn (so a printed photo is not enough), and returns `count` face templates. */
export async function scanFace(count = 1) {
  if (!document.getElementById('face-css')) {
    const css = document.createElement('link');
    css.id = 'face-css'; css.rel = 'stylesheet'; css.href = new URL('./face.css', import.meta.url).href;
    document.head.append(css);
  }
  const dialog = document.createElement('dialog');
  dialog.className = 'face-scan';
  dialog.setAttribute('aria-label', 'Face scan');
  const video = document.createElement('video'), status = document.createElement('p'), cancel = document.createElement('button');
  video.muted = true; video.playsInline = true;
  status.setAttribute('role', 'status'); status.textContent = 'Starting the camera…';
  cancel.type = 'button'; cancel.textContent = 'Cancel';
  dialog.append(video, status, cancel);
  document.body.append(dialog);
  let stopped = false, stream = null;
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { stopped = true; });
  dialog.showModal();
  const check = () => { if (stopped) throw new Error('Face scan cancelled.'); };
  try {
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); }
    catch (error) { throw cameraProblem(error); }
    check();
    video.srcObject = stream;
    await video.play();
    status.textContent = 'Loading face recognition…';
    const faceapi = await model();
    const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.6 });
    const samples = [];
    let step = 'front', until = Date.now() + 45e3;
    while (samples.length < count) {
      check();
      if (Date.now() > until) throw new Error('The face scan timed out. Try again in better light.');
      await new Promise(resolve => setTimeout(resolve, 120));
      const faces = await faceapi.detectAllFaces(video, options).withFaceLandmarks();
      check();
      if (faces.length !== 1) { status.textContent = faces.length ? 'Only one person can be in the picture.' : 'Put your face in the middle of the picture.'; continue; }
      if (faces[0].detection.box.width < video.videoWidth * 0.22) { status.textContent = 'Move a little closer.'; continue; }
      const points = faces[0].landmarks.positions;
      if (step === 'front') { if (facingCamera(points)) step = 'turn'; else status.textContent = 'Look straight at the camera.'; }
      else if (step === 'turn') { status.textContent = 'Now turn your head to one side.'; if (turnedAway(points)) step = 'back'; }
      else if (!facingCamera(points)) status.textContent = 'Great. Now look straight at the camera again.';
      else {
        status.textContent = 'Hold still…';
        const found = await faceapi.detectSingleFace(video, options).withFaceLandmarks().withFaceDescriptor();
        if (found && facingCamera(found.landmarks.positions)) samples.push(Array.from(found.descriptor));
      }
    }
    return samples;
  } finally {
    stream?.getTracks().forEach(track => track.stop());
    if (dialog.open) dialog.close();
    dialog.remove();
  }
}

async function request(url, options) {
  let response;
  try { response = await fetch(url, options); }
  catch { throw new Error('Could not reach Viora. Check your connection and try again.'); }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { code: data.code });
  return data;
}

export function initFaceSettings({ api, token, email }) {
  const $ = id => document.getElementById(id);
  const card = $('face-card');
  if (!card) return;
  const dialog = $('sdlg'), form = $('face-form'), list = $('face-list'), password = $('face-password'), consent = $('face-consent');
  let needsPassword = true;
  const say = text => { $('face-status').textContent = text; };
  const call = (path, body) => request(api + '/api/account/face' + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body && JSON.stringify(body)
  });
  const mine = () => { const saved = remembered(); return saved?.email === email() ? saved : null; };
  const busy = on => card.querySelectorAll('button').forEach(b => { b.disabled = on; });
  function render(devices) {
    list.textContent = '';
    if (!devices.length) { const li = document.createElement('li'); li.textContent = 'Face sign-in is off.'; list.append(li); }
    for (const d of devices) {
      const li = document.createElement('li'), text = document.createElement('span'), remove = document.createElement('button');
      const date = value => new Date(value).toLocaleDateString();
      text.textContent = `${d.name}${mine()?.deviceId === d.id ? ' (this device)' : ''} · added ${date(d.createdAt)} · ${d.lastUsedAt ? 'last used ' + date(d.lastUsedAt) : 'not used yet'} `;
      remove.type = 'button'; remove.className = 'vs-action'; remove.textContent = 'Remove';
      remove.addEventListener('click', async () => {
        if (needsPassword && !password.value) { password.focus(); return say('Enter your current password, then choose Remove again.'); }
        if (!window.confirm(`Remove face sign-in for "${d.name}"?`)) return;
        busy(true); say('Working…');
        try {
          const data = await call('/remove', { id: d.id, password: password.value });
          if (mine()?.deviceId === d.id) remember(null);
          password.value = ''; render(data.devices); say('Removed.');
        } catch (error) { say(error.message); }
        finally { busy(false); }
      });
      li.append(text, remove);
      list.append(li);
    }
  }
  async function load() {
    say('Loading…'); form.hidden = true; list.textContent = '';
    try {
      const data = await call('');
      needsPassword = data.needsPassword;
      $('face-password-row').hidden = !needsPassword;
      render(data.devices); form.hidden = false;
      $('face-add').hidden = !supported();
      say(supported() ? '' : 'This browser cannot use the camera for face sign-in.');
    } catch (error) { say(error.message); }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!supported()) return;
    if (!consent.checked) return say('Tick the box to agree first.');
    if (needsPassword && !password.value) return say('Enter your current password.');
    busy(true); say('');
    try {
      const samples = await scanFace(3);
      say('Saving…');
      const data = await call('', { samples, consent: true, password: password.value, name: $('face-name').value, replace: mine()?.deviceId });
      const saved = remember({ email: email(), deviceId: data.deviceId, deviceKey: data.deviceKey });
      form.reset(); render(data.devices);
      say(saved ? 'Face sign-in is on for this device.' : 'This browser would not save the setup. Turn off private browsing and try again.');
    } catch (error) { say(error.message); }
    finally { busy(false); }
  });
  dialog.addEventListener('click', event => { if (event.target.closest('[data-settings-tab="security"]')) load(); });
  dialog.addEventListener('close', () => { form.reset(); list.textContent = ''; say(''); });
}

export function initFaceLogin({ api, finish, done }) {
  const button = document.getElementById('face-signin');
  if (!button || !supported()) return;
  const status = document.getElementById('face-status');
  button.hidden = false;
  button.addEventListener('click', async () => {
    const saved = remembered();
    if (!saved) { status.textContent = 'Face sign-in is not set up on this device yet. Sign in another way, then set it up in Settings > Security.'; return; }
    button.disabled = true; status.textContent = '';
    try {
      const [sample] = await scanFace(1);
      status.textContent = 'Checking…';
      const data = await request(api + '/api/auth/face', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: saved.email, deviceKey: saved.deviceKey, sample }) });
      await finish(data.token, data.provider);
      done();
    } catch (error) {
      if (error.code === 'face_not_set_up') remember(null); // removed elsewhere: forget the stale key
      status.textContent = error.message; button.disabled = false;
    }
  });
}

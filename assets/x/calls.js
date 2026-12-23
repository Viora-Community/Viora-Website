/* Voice, video and screen sharing. Media goes straight between browsers (WebRTC). The server only says who is in a
   call and carries the setup messages. One call at a time, for at most six people. */
const PING_MS = 10000, RING_MS = 45000, NO_ANSWER_MS = 45000;

export function createCalls({ local, ic, esc, toast, initials, colorOf, openDM, onChange = () => {}, rtc = globalThis.RTCPeerConnection }) {
  let call = null, ringing = null, me = null;
  const active = new Map(); // chat key -> the call going on there
  const keyOf = view => view.scopeType === 'channel' ? 'channel:' + view.channelId : 'dm:' + (view.users || []).find(id => id !== me);
  const people = n => n + (n === 1 ? ' person' : ' people');

  /* ---------- screen ---------- */
  let root = null;
  function layer() {
    if (!root) { root = document.createElement('div'); root.id = 'call-root'; document.body.append(root); }
    return root;
  }
  const button = (act, icon, label, extra = '') => `<button type="button" class="vc-call-btn ${extra}" data-call="${act}" aria-label="${label}" title="${label}">${ic(icon)}<span>${label}</span></button>`;

  function openScreen() {
    const box = document.createElement('section');
    box.className = 'vc-call';
    box.setAttribute('aria-label', 'Call with ' + call.title);
    box.innerHTML = `<header class="vc-call-head"><div><b>${esc(call.title)}</b><small data-status>Connecting…</small></div>
        <button type="button" class="vc-icon" data-call="size" aria-label="Minimize call" title="Minimize">${ic('minimize')}</button></header>
      <div class="vc-call-grid" data-grid></div>
      <button type="button" class="vc-btn sm primary vc-call-hear" data-call="hear" hidden>Tap to hear the call</button>
      <footer class="vc-call-bar"></footer>`;
    box.addEventListener('click', event => {
      const act = event.target.closest('[data-call]')?.dataset.call;
      if (act === 'mic') toggleMic();
      if (act === 'camera') toggleCamera();
      if (act === 'screen') toggleScreen();
      if (act === 'leave') end();
      if (act === 'size') box.classList.toggle('small');
      if (act === 'hear') { box.querySelectorAll('video, audio').forEach(v => v.play().catch(() => {})); box.querySelector('.vc-call-hear').hidden = true; }
      if (!act && box.classList.contains('small')) box.classList.remove('small');
    });
    layer().append(box);
    call.box = box;
  }

  function tile(id) {
    const grid = call.box.querySelector('[data-grid]');
    let el = grid.querySelector(`[data-tile="${CSS.escape(id)}"]`);
    if (!el) {
      el = document.createElement('figure');
      el.className = 'vc-call-tile';
      el.dataset.tile = id;
      // Sound plays on its own element: a video element waits for a first frame, which a voice call never sends.
      el.innerHTML = `<video autoplay playsinline muted></video>${id === 'me' ? '' : '<audio autoplay></audio>'}<span class="vc-call-face"></span><figcaption></figcaption>`;
      el.querySelector('video').muted = true;
      grid.append(el);
    }
    return el;
  }

  function attach(element, track, blocked = () => {}) {
    if (!track || element.srcObject?.getTracks()[0] === track) return;
    element.srcObject = new MediaStream([track]);
    element.play().catch(blocked);
  }

  function paintTile(id, user, media, stream, note = '') {
    const el = tile(id), video = el.querySelector('video'), face = el.querySelector('.vc-call-face');
    attach(video, stream?.getVideoTracks()[0]);
    const audio = el.querySelector('audio');
    if (audio) attach(audio, stream?.getAudioTracks()[0], () => call?.box.querySelector('.vc-call-hear')?.removeAttribute('hidden'));
    const showing = !!(media.video || media.screen);
    el.classList.toggle('video', showing);
    el.classList.toggle('screen', !!media.screen);
    el.classList.toggle('mirror', id === 'me' && !media.screen);
    face.style.background = colorOf(user.name || '');
    face.innerHTML = user.avatar ? `<img src="${esc(user.avatar)}" alt="">` : esc(initials(user.name));
    el.querySelector('figcaption').innerHTML = `${media.audio ? '' : ic('micoff')}<span>${esc(id === 'me' ? 'You' : user.name)}${note ? ' · ' + esc(note) : ''}</span>`;
  }

  function paint() {
    if (!call?.box) return;
    paintTile('me', call.self, mediaNow(), call.preview);
    for (const [id, p] of call.peers) {
      const state = p.pc.connectionState;
      paintTile(id, p.user, p.media, p.stream, state === 'connected' ? '' : state === 'failed' ? 'cannot connect' : 'connecting');
    }
    const grid = call.box.querySelector('[data-grid]');
    for (const el of [...grid.children]) if (el.dataset.tile !== 'me' && !call.peers.has(el.dataset.tile)) el.remove();
    grid.dataset.count = String(grid.children.length);
    const bar = call.box.querySelector('.vc-call-bar');
    const media = mediaNow(), canShare = !!navigator.mediaDevices?.getDisplayMedia;
    const html = button('mic', media.audio ? 'mic' : 'micoff', media.audio ? 'Mute' : 'Unmute', media.audio ? '' : 'off')
      + button('camera', media.video ? 'video' : 'videooff', media.video ? 'Stop video' : 'Start video', media.video ? '' : 'off')
      + (canShare ? button('screen', 'screen', media.screen ? 'Stop sharing' : 'Share screen', media.screen ? 'on' : '') : '')
      + button('leave', 'phonedown', 'Leave', 'leave');
    if (bar.dataset.html !== html) { bar.dataset.html = html; bar.innerHTML = html; }
    status();
  }

  function status() {
    const el = call?.box?.querySelector('[data-status]');
    if (!el) return;
    const seconds = Math.floor((Date.now() - call.since) / 1000);
    const clock = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    el.textContent = !call.peerId ? 'Connecting…' : !call.peers.size ? (call.scope.scopeType === 'dm' ? 'Calling…' : 'Waiting for others to join') : clock + ' · ' + people(call.peers.size + 1);
  }

  /* ---------- connections ---------- */
  const mediaNow = () => ({ audio: !!call.mic?.enabled, video: !!call.camera, screen: !!call.screen });
  const videoTrack = () => call.screen || call.camera || null;

  function send(peerId, data) {
    const current = call, p = current.peers.get(peerId);
    if (!p) return;
    // In order: an address candidate must not arrive before the offer it belongs to.
    p.outbox = p.outbox.then(() => current === call && local.call('signal', { room: current.room, peerId: current.peerId, to: peerId, data })).catch(() => {});
  }

  function addPeer(peerId, user, media = { audio: true }) {
    let p = call.peers.get(peerId);
    if (p) return p;
    const pc = new rtc({ iceServers: call.iceServers });
    p = { pc, user, media, stream: new MediaStream(), outbox: Promise.resolve(), waiting: [], queue: Promise.resolve(), offerer: false, sender: null };
    call.peers.set(peerId, p);
    pc.onicecandidate = event => { if (event.candidate) send(peerId, { candidate: event.candidate.toJSON() }); };
    pc.ontrack = event => { if (!p.stream.getTracks().includes(event.track)) p.stream.addTrack(event.track); paint(); };
    pc.onconnectionstatechange = () => {
      if (!call || call.peers.get(peerId) !== p) return;
      if (pc.connectionState === 'failed' && p.offerer && !p.retried) { p.retried = true; offer(peerId, p, { iceRestart: true }).catch(() => {}); }
      if (pc.connectionState === 'connected') p.retried = false;
      paint();
    };
    return p;
  }

  async function offer(peerId, p, options) {
    const description = await p.pc.createOffer(options);
    await p.pc.setLocalDescription(description);
    send(peerId, { description: { type: 'offer', sdp: description.sdp } });
  }

  /* The newcomer calls everyone already there. Both media lines exist from the start, so turning the camera or
     screen on later only swaps the track and needs no new negotiation. */
  async function connectTo(peer) {
    const p = addPeer(peer.peerId, peer.user, peer.media);
    p.offerer = true;
    p.pc.addTransceiver(call.mic || 'audio', { direction: 'sendrecv' });
    p.sender = p.pc.addTransceiver(videoTrack() || 'video', { direction: 'sendrecv' }).sender;
    await offer(peer.peerId, p);
  }

  async function receive(from, data) {
    const known = call.peers.get(from) || addPeer(from, call.names.get(from) || { name: 'Guest' });
    const current = call;
    known.queue = known.queue.then(async () => {
      if (current !== call) return;
      const pc = known.pc;
      if (data.description) {
        await pc.setRemoteDescription(data.description);
        if (data.description.type === 'offer') {
          for (const transceiver of pc.getTransceivers()) {
            const kind = transceiver.receiver.track.kind;
            transceiver.direction = 'sendrecv';
            if (kind === 'video') known.sender = transceiver.sender;
            await transceiver.sender.replaceTrack(kind === 'video' ? videoTrack() : call.mic);
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          send(from, { description: { type: 'answer', sdp: answer.sdp } });
        }
        for (const candidate of known.waiting.splice(0)) await pc.addIceCandidate(candidate).catch(() => {});
      }
      if (data.candidate) {
        if (pc.remoteDescription) await pc.addIceCandidate(data.candidate).catch(() => {});
        else known.waiting.push(data.candidate);
      }
    }).catch(error => console.warn('[call]', error));
    await known.queue;
  }

  function reconcile(view) {
    if (!call || view.room !== call.room) return;
    if (!view.peers.some(p => p.peerId === call.peerId)) return end('You left this call, or joined it on another device.', { silent: true });
    const present = new Set(view.peers.map(p => p.peerId));
    for (const peer of view.peers) {
      if (peer.peerId === call.peerId) continue;
      call.names.set(peer.peerId, peer.user);
      const p = call.peers.get(peer.peerId);
      if (p) Object.assign(p, { user: peer.user, media: peer.media });
    }
    for (const [id, p] of call.peers) if (!present.has(id)) { p.pc.close(); call.peers.delete(id); }
    if (view.peers.length > 1) call.answered = true;
    else if (call.answered && call.scope.scopeType === 'dm') return end('The call ended.');
    paint();
  }

  /* ---------- starting and ending ---------- */
  async function start({ scope, title, video = false, self }) {
    if (call) { if (call.box) call.box.classList.remove('small'); return toast('You are already in a call.', true); }
    if (!scope) return toast('Calls need a friend or a shared community.', true);
    if (!rtc || !navigator.mediaDevices?.getUserMedia) return toast('This browser cannot make calls.', true);
    hideRing();
    const current = call = { scope, title, self, peers: new Map(), names: new Map(), early: [], since: Date.now(), peerId: '', room: '', mic: null, camera: null, screen: null, preview: new MediaStream() };
    openScreen(); paint();
    try {
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: video ? { facingMode: 'user' } : false }); }
      catch (error) {
        if (!video) throw error;
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        toast('The camera could not be used, so this is a voice call.', true);
      }
      if (current !== call) return stream.getTracks().forEach(t => t.stop());
      current.mic = stream.getAudioTracks()[0] || null;
      current.camera = stream.getVideoTracks()[0] || null;
      if (current.camera) current.preview.addTrack(current.camera);
      const joined = await local.call('join', { ...scope, media: mediaNow() });
      if (current !== call) return local.call('leave', { room: joined.room, peerId: joined.peerId }).catch(() => {});
      Object.assign(current, { room: joined.room, peerId: joined.peerId, iceServers: joined.iceServers, since: Date.now() });
      current.clock = setInterval(status, 1000);
      current.pinger = setInterval(ping, PING_MS);
      if (scope.scopeType === 'dm' && !joined.peers.length) current.noAnswer = setTimeout(() => { if (current === call && !current.peers.size) end('No answer.'); }, NO_ANSWER_MS);
      for (const peer of joined.peers) { current.names.set(peer.peerId, peer.user); current.answered = true; connectTo(peer).catch(error => console.warn('[call]', error)); }
      for (const signal of current.early.splice(0)) if (signal.to === current.peerId) receive(signal.from, signal.data);
      paint(); onChange();
    } catch (error) {
      const blocked = error?.name === 'NotAllowedError' || error?.name === 'SecurityError';
      if (current === call) end(blocked ? 'Allow the microphone in your browser to make calls.' : error?.name === 'NotFoundError' ? 'No microphone was found.' : error?.message || 'The call could not start.');
    }
  }

  async function ping() {
    const current = call;
    if (!current?.peerId) return;
    try { const view = await local.call('ping', { room: current.room, peerId: current.peerId, media: mediaNow() }); if (current === call) reconcile(view); }
    catch (error) { if (current === call && [403, 404].includes(error.status)) end(error.message, { silent: true }); }
  }

  function end(message = '', { silent = false } = {}) {
    const current = call;
    if (!current) return;
    call = null;
    clearInterval(current.clock); clearInterval(current.pinger); clearTimeout(current.noAnswer);
    for (const p of current.peers.values()) p.pc.close();
    for (const track of [current.mic, current.camera, current.screen]) track?.stop();
    current.box?.remove();
    if (current.peerId && !silent) local.call('leave', { room: current.room, peerId: current.peerId }).catch(() => {});
    if (message) toast(message);
    onChange();
  }

  /* ---------- microphone, camera and screen ---------- */
  async function useVideo() {
    const track = videoTrack();
    call.preview.getTracks().forEach(t => call.preview.removeTrack(t));
    if (track) call.preview.addTrack(track);
    for (const p of call.peers.values()) await p.sender?.replaceTrack(track).catch(() => {});
    const own = call.box.querySelector('[data-tile="me"] video');
    if (own) own.srcObject = null; // shows the new track at once
    paint(); ping();
  }
  function toggleMic() { if (!call?.mic) return; call.mic.enabled = !call.mic.enabled; paint(); ping(); }
  async function toggleCamera() {
    const current = call;
    if (!current) return;
    if (current.camera) { current.camera.stop(); current.camera = null; return useVideo(); }
    try {
      const track = (await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })).getVideoTracks()[0];
      if (current !== call) return track.stop();
      current.camera = track; await useVideo();
    } catch { toast('The camera could not be used.', true); }
  }
  async function toggleScreen() {
    const current = call;
    if (!current) return;
    if (current.screen) { current.screen.stop(); current.screen = null; return useVideo(); }
    try {
      const track = (await navigator.mediaDevices.getDisplayMedia({ video: true })).getVideoTracks()[0];
      if (current !== call) return track.stop();
      current.screen = track;
      track.onended = () => { if (current === call && current.screen === track) { current.screen = null; useVideo(); } };
      await useVideo();
    } catch {}
  }

  /* ---------- incoming ---------- */
  let ringBox = null, ringStop = null, audio = null;
  /* Browsers only allow sound after a tap or key press, so the first one gets the ringtone ready. */
  function unlock() {
    try { audio ||= new AudioContext(); if (audio.state === 'suspended') audio.resume().catch(() => {}); } catch {}
  }
  addEventListener('pointerdown', unlock, { capture: true });
  addEventListener('keydown', unlock, { capture: true });
  /* A phone-like double ring with vibration, repeated until answered. */
  function tone() {
    unlock();
    const note = (frequency, at) => {
      if (!audio) return;
      const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
      o.frequency.value = frequency;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.42);
    };
    const ringOnce = () => {
      try { for (const at of [0, 0.55]) { note(880, at); note(660, at + 0.2); } } catch {}
      try { navigator.vibrate?.([500, 200, 500]); } catch {}
    };
    ringOnce();
    const timer = setInterval(ringOnce, 2500);
    return () => { clearInterval(timer); try { navigator.vibrate?.(0); } catch {} };
  }
  /* Once it is answered or declined here, the ringing notification has done its job. */
  function clearNotice(userId) {
    globalThis.navigator?.serviceWorker?.getRegistration()
      .then(reg => reg?.getNotifications({ tag: 'viora-call-' + userId }))
      .then(list => list?.forEach(n => n.close())).catch(() => {});
  }
  function hideRing() {
    ringBox?.remove(); ringBox = null; ringStop?.(); ringStop = null;
    clearTimeout(ringing?.timer); ringing = null;
  }
  function ring(data) {
    if (call) return call.room === data.room ? undefined : toast(data.from.name + ' is calling you.');
    if (ringing?.room === data.room) return;
    hideRing();
    ringing = { room: data.room, timer: setTimeout(hideRing, RING_MS) };
    ringBox = document.createElement('div');
    ringBox.className = 'vc-ring';
    ringBox.setAttribute('role', 'alertdialog');
    ringBox.setAttribute('aria-label', 'Incoming call');
    ringBox.innerHTML = `<span class="vc-call-face" style="background:${colorOf(data.from.name)}">${data.from.avatar ? `<img src="${esc(data.from.avatar)}" alt="">` : esc(initials(data.from.name))}</span>
      <div><b>${esc(data.from.name)}</b><small>Incoming ${data.video ? 'video' : 'voice'} call</small></div>
      ${button('decline', 'phonedown', 'Decline', 'leave')}${button('accept', data.video ? 'video' : 'phone', 'Accept', 'accept')}`;
    ringBox.addEventListener('click', async event => {
      const act = event.target.closest('[data-call]')?.dataset.call;
      if (act === 'decline') { hideRing(); clearNotice(data.from.id); local.call('decline', { room: data.room }).catch(() => {}); }
      if (act === 'accept') { hideRing(); clearNotice(data.from.id); await openDM(data.from, { video: !!data.video }); }
    });
    layer().append(ringBox);
    ringStop = tone();
  }

  /* ---------- live events ---------- */
  function handle(name, data) {
    if (name === 'call') {
      const key = keyOf(data);
      if (data.peers.length) active.set(key, data); else active.delete(key);
      if (ringing?.room === data.room && (!data.peers.length || data.peers.some(p => p.user.id === me))) hideRing();
      if (call?.room === data.room) reconcile(data);
      onChange();
    }
    if (name === 'call-signal') {
      if (!call) return;
      if (!call.peerId) call.early.push(data);
      else if (data.room === call.room && data.to === call.peerId) receive(data.from, data.data);
    }
    if (name === 'call-ring') ring(data);
    if (name === 'call-declined' && call?.room === data.room) end('Call declined.');
  }

  async function refresh() {
    try {
      const { calls, me: id } = await local.call('list');
      me = id || me;
      active.clear();
      for (const view of calls || []) active.set(keyOf(view), view);
      onChange();
      // Opened from a notification, or back from the background, while a friend is still calling.
      const waiting = (calls || []).find(view => view.scopeType === 'dm' && view.peers.length === 1 && view.peers[0].user.id !== me);
      if (waiting) ring({ room: waiting.room, from: waiting.peers[0].user, video: !!waiting.peers[0].media?.video });
      else if (ringing && !(calls || []).some(view => view.room === ringing.room)) hideRing();
    } catch {}
  }
  addEventListener('pagehide', () => end());

  return {
    start, end, handle, refresh,
    setMe: id => { me = id || me; },
    /* The number of people in the call of this chat, or 0. */
    count: scope => !scope ? 0 : active.get(scope.scopeType === 'channel' ? 'channel:' + scope.scopeId : 'dm:' + scope.to)?.peers.length || 0,
    busyHere: scope => !!call && !!scope && call.scope.scopeType === scope.scopeType && (scope.scopeType === 'channel' ? call.scope.scopeId === scope.scopeId : call.scope.to === scope.to)
  };
}

/* More ways to chat: voice messages, slash commands, forwarding, a files-and-links list, saving a chat as text,
   text size and compact view, big emoji and double-click to like. */

/* ---------- pure helpers (tested in tests/community-more.test.mjs) ---------- */
export const COMMANDS = [
  ['/shrug', 'Add ¯\\_(ツ)_/¯'], ['/flip', 'Flip a table'], ['/unflip', 'Put the table back'], ['/me', 'Say what you are doing'],
  ['/roll', 'Roll a die, or /roll 20'], ['/coin', 'Flip a coin'], ['/pick', 'Choose one: /pick pizza, tacos'],
  ['/poll', 'Create a poll'], ['/checklist', 'Create a checklist']
];
const TAILS = { shrug: '¯\\_(ツ)_/¯', flip: '(╯°□°)╯︵ ┻━┻', unflip: '┬─┬ ノ( ゜-゜ノ)' };
/* What a typed line turns into: { text } to send, { open } for a form, or null when it is not a command. */
export function runCommand(input, random = Math.random) {
  const match = /^\/([a-z]+)(?:\s+([\s\S]*))?$/i.exec(String(input).trim());
  if (!match) return null;
  const name = match[1].toLowerCase(), rest = (match[2] || '').trim(), any = n => Math.floor(random() * n);
  if (Object.hasOwn(TAILS, name)) return { text: (rest ? rest + ' ' : '') + TAILS[name] };
  if (name === 'me') return rest ? { text: '_' + rest + '_' } : null;
  if (name === 'roll') { const sides = Math.min(1000, Math.max(2, parseInt(rest, 10) || 6)); return { text: `🎲 Rolled **${any(sides) + 1}** (1–${sides})` }; }
  if (name === 'coin') return { text: `🪙 **${any(2) ? 'Heads' : 'Tails'}**` };
  if (name === 'pick') { const options = rest.split(/[,|]/).map(x => x.trim()).filter(Boolean); return options.length > 1 ? { text: `👉 I pick **${options[any(options.length)]}** (from ${options.join(', ')})` } : null; }
  if (name === 'poll' || name === 'checklist') return { open: 'new-' + name };
  return null;
}
/* One to six emoji and nothing else are shown large. */
export function emojiOnly(text) {
  const value = String(text || '').replace(/\s+/g, '');
  if (!value || value.length > 48 || !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(value)) return false;
  const parts = [...new Intl.Segmenter().segment(value)].map(s => s.segment);
  return parts.length <= 6 && parts.every(p => /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(p));
}
export function linksIn(messages) {
  const seen = new Map();
  for (const m of messages) if (!m.deleted) for (const url of String(m.content || '').match(/https?:\/\/[^\s<>()"'`]+[^\s<>()"'`.,!?;:]/g) || []) seen.set(url, m);
  return [...seen].map(([url, m]) => ({ url, from: m.author?.name || 'Someone', id: m.id })).reverse();
}
export function chatText(title, messages) {
  const line = m => `[${new Date(m.createdAt).toLocaleString()}] ${m.author?.name || 'Someone'}: ${[m.content, ...(m.attachments || []).map(a => '(file: ' + a.name + ')')].filter(Boolean).join(' ')}`;
  return title + '\n\n' + messages.filter(m => !m.deleted).map(line).join('\n') + '\n';
}

/* ---------- page behaviour ---------- */
const LOOK_KEY = 'viora_community_look';
export function initMore(app) {
  const { state, ic, esc, toast } = app;
  const $ = selector => document.querySelector(selector);
  const chatKey = () => state.view.channelId || state.view.dmId || '';

  /* text size and compact view, remembered on this device */
  let look = {}; try { look = JSON.parse(localStorage.getItem(LOOK_KEY)) || {}; } catch {}
  function applyLook() {
    document.documentElement.dataset.vcSize = look.size || '';
    document.documentElement.classList.toggle('vc-compact', !!look.compact);
  }
  applyLook();
  const saveLook = () => { applyLook(); try { localStorage.setItem(LOOK_KEY, JSON.stringify(look)); } catch {} };

  /* voice messages */
  let rec = null;
  const clock = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  function stopRecording(send) {
    const current = rec;
    if (!current) return;
    current.send = send;
    if (current.recorder.state !== 'inactive') current.recorder.stop();
  }
  async function record() {
    if (rec) return stopRecording(true);
    if (!globalThis.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return toast('This browser cannot record voice messages.', true);
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { return toast('Allow the microphone in your browser to record.', true); }
    const form = $('#composer-form');
    if (!form || rec) return stream.getTracks().forEach(t => t.stop());
    const type = ['audio/webm', 'audio/mp4'].find(t => MediaRecorder.isTypeSupported(t));
    if (!type) { stream.getTracks().forEach(t => t.stop()); return toast('This browser cannot record voice messages.', true); }
    const recorder = new MediaRecorder(stream, { mimeType: type, audioBitsPerSecond: 32000 });
    const current = rec = { recorder, chat: chatKey(), chunks: [], seconds: 0, send: false };
    const bar = document.createElement('div');
    bar.className = 'vc-rec';
    bar.setAttribute('role', 'status');
    bar.innerHTML = `<i aria-hidden="true"></i><span>Recording <b>0:00</b></span><button type="button" class="vc-btn sm ghost" data-more="rec-cancel">Cancel</button><button type="button" class="vc-btn sm primary" data-more="rec-send">Send</button>`;
    form.prepend(bar);
    current.timer = setInterval(() => {
      // Leaving the chat throws the recording away, so it can never go to someone else.
      if (!bar.isConnected || chatKey() !== current.chat) return stopRecording(false);
      bar.querySelector('b').textContent = clock(++current.seconds);
      if (current.seconds >= 180) stopRecording(true);
    }, 1000);
    recorder.ondataavailable = event => current.chunks.push(event.data);
    recorder.onstop = async () => {
      clearInterval(current.timer); stream.getTracks().forEach(t => t.stop()); bar.remove(); rec = null;
      if (!current.send || chatKey() !== current.chat) return;
      const file = new File(current.chunks, `Voice message ${clock(Math.max(1, current.seconds)).replace(':', '.')}.${type === 'audio/mp4' ? 'm4a' : 'weba'}`, { type });
      const before = state.pendingAttachments.length;
      await app.addFiles([file]);
      if (state.pendingAttachments.length > before && chatKey() === current.chat) app.send();
    };
    recorder.start();
  }

  /* forward a message's text to another chat */
  function forward(id) {
    const message = state.messages.find(m => m.id === id);
    if (!message?.content) return toast('Only messages with text can be forwarded.', true);
    const inDm = new Set(state.dms.filter(d => d.type !== 'group').flatMap(d => (d.members || []).map(m => m.id)));
    const targets = [
      // Friends with no conversation yet: it is started when picked.
      ...(state.friends || []).filter(f => !inDm.has(f.id)).map(f => ({ label: f.name, hint: 'Friend', friend: f })),
      ...state.dms.map(d => ({ label: d.name, hint: 'Direct message', path: `/dms/${encodeURIComponent(d.id)}/messages` })),
      ...state.communities.flatMap(c => (c.channels || []).filter(ch => ch.canPost !== false).map(ch => ({ label: '#' + ch.name, hint: c.name, path: `/channels/${encodeURIComponent(ch.id)}/messages` })))
    ];
    const card = app.openModal({ title: 'Forward message', subtitle: message.attachments?.length ? 'The text is sent. Files are not.' : 'Choose where to send it', html: `<div class="vc-field"><input id="fw-search" placeholder="Search chats" autocomplete="off" aria-label="Search chats"></div><div class="vc-list vc-jump" id="fw-list"></div>` });
    const input = card.querySelector('#fw-search'), list = card.querySelector('#fw-list');
    const paint = () => {
      const q = input.value.trim().toLowerCase();
      list.innerHTML = targets.map((t, i) => (t.label + ' ' + t.hint).toLowerCase().includes(q) ? `<button type="button" class="vc-result" data-i="${i}"><span><b>${esc(t.label)}</b><small>${esc(t.hint)}</small></span></button>` : '').join('') || '<div class="vc-side-empty">No chats found.</div>';
    };
    input.oninput = paint; paint();
    list.onclick = async event => {
      const target = targets[event.target.closest('[data-i]')?.dataset.i];
      if (!target) return;
      app.closeModal();
      const quoted = message.content.split('\n').map(x => '> ' + x).join('\n');
      try {
        const path = target.path || `/dms/${encodeURIComponent(await app.dmWith(target.friend))}/messages`;
        await app.api(path, { method: 'POST', body: { content: `↪ **Forwarded from ${message.author?.name || 'someone'}**\n${quoted}` } }); toast('Forwarded to ' + target.label);
      }
      catch (e) { toast(e.message, true); }
    };
  }

  /* photos, files and links; saving the chat; how it looks */
  function tools() {
    const loaded = state.messages.filter(m => !m.deleted);
    const files = loaded.flatMap(m => (m.attachments || []).map(a => ({ ...a, from: m.author?.name || 'Someone' }))).reverse();
    const pictures = files.filter(a => a.contentType?.startsWith('image/') && a.url), others = files.filter(a => !pictures.includes(a) && a.url), links = linksIn(loaded);
    const link = (url, label, small, extra = '') => `<a class="vc-result" href="${esc(url)}" target="_blank" rel="noopener noreferrer"${extra}><span style="min-width:0"><b>${esc(label)}</b><small>${esc(small)}</small></span></a>`;
    const card = app.openModal({ title: 'Chat tools', subtitle: 'Shows what is loaded in this chat', wide: true, html: `
      <div class="vc-section-head"><h2 style="font-size:13px">Photos</h2></div>
      ${pictures.length ? `<div class="vc-gallery">${pictures.map(a => `<a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer"><img src="${esc(a.url)}" alt="${esc(a.name)}" loading="lazy"></a>`).join('')}</div>` : '<div class="vc-side-empty">No photos yet.</div>'}
      <div class="vc-section-head"><h2 style="font-size:13px">Files</h2></div>
      <div class="vc-list">${others.map(a => link(a.url, a.name, 'From ' + a.from, ` download="${esc(a.name)}"`)).join('') || '<div class="vc-side-empty">No files yet.</div>'}</div>
      <div class="vc-section-head"><h2 style="font-size:13px">Links</h2></div>
      <div class="vc-list">${links.map(l => link(l.url, l.url, 'From ' + l.from)).join('') || '<div class="vc-side-empty">No links yet.</div>'}</div>
      <div class="vc-section-head"><h2 style="font-size:13px">How chats look</h2></div>
      <div class="vc-field"><label for="look-size">Text size</label><select id="look-size"><option value="">Normal</option><option value="small">Small</option><option value="large">Large</option><option value="huge">Extra large</option></select></div>
      <label class="vc-switch"><span>Compact messages</span><input type="checkbox" id="look-compact"></label>
      <div class="vc-modal-actions"><button type="button" class="vc-btn ghost" id="chat-export">Save chat as text</button><button type="button" class="vc-btn primary" data-close-modal>Done</button></div>` });
    const size = card.querySelector('#look-size'), compact = card.querySelector('#look-compact');
    size.value = look.size || ''; compact.checked = !!look.compact;
    size.onchange = () => { look.size = size.value; saveLook(); };
    compact.onchange = () => { look.compact = compact.checked; saveLook(); };
    card.querySelector('#chat-export').onclick = () => {
      if (!loaded.length) return toast('There are no messages to save.', true);
      const title = app.chatTitle(), url = URL.createObjectURL(new Blob([chatText(title, state.messages)], { type: 'text/plain' }));
      const a = document.createElement('a');
      a.href = url; a.download = (title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'chat') + '.txt';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
  }

  /* command suggestions while typing "/" */
  function suggest(input) {
    $('#vc-commands')?.remove();
    const typed = input.value.toLowerCase();
    if (!/^\/[a-z]*$/.test(typed)) return;
    const found = COMMANDS.filter(([name]) => name.startsWith(typed) && name !== typed);
    if (!found.length) return;
    const list = document.createElement('div');
    list.id = 'vc-commands'; list.className = 'vx-mentions';
    list.innerHTML = found.map(([name, what]) => `<button type="button" data-command="${name}"><b>${name}</b><span>${esc(what)}</span></button>`).join('');
    $('#composer-form')?.append(list);
  }
  document.addEventListener('input', event => { if (event.target.id === 'composer-input') suggest(event.target); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' || event.key === 'Enter') $('#vc-commands')?.remove(); });

  document.addEventListener('click', event => {
    const command = event.target.closest('[data-command]');
    if (command) {
      const input = $('#composer-input');
      $('#vc-commands')?.remove();
      if (input) { input.value = command.dataset.command + ' '; input.focus(); input.dispatchEvent(new Event('input', { bubbles: true })); }
      return;
    }
    const act = event.target.closest('[data-more]')?.dataset.more;
    if (act === 'voice') record();
    if (act === 'rec-send') stopRecording(true);
    if (act === 'rec-cancel') stopRecording(false);
    if (act === 'tools') tools();
    const fw = event.target.closest('[data-act="forward-message"]');
    if (fw) forward(fw.dataset.mid);
  });

  /* double-click a message to like it */
  document.addEventListener('dblclick', event => {
    const text = event.target.closest('.vc-msg[data-mid] .vc-msg-md');
    if (!text || event.target.closest('a, button, input, textarea, pre, code')) return;
    const row = text.closest('.vc-msg'), button = document.createElement('button');
    button.type = 'button'; button.hidden = true;
    Object.assign(button.dataset, { act: 'react', mid: row.dataset.mid, emoji: '❤️' });
    row.append(button); button.click(); button.remove();
    getSelection()?.removeAllRanges();
  });
}

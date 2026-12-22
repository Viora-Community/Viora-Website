/* "Share chat": makes a read-only link to a copy of the open chat, and lists links so they can be turned off.
   Only message text is sent. Attached files stay on this device. */
export const shareMessages = chat => (chat?.messages || [])
  .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
  .map(m => ({ role: m.role, content: m.content }));

export const shareUrl = (id, base = location.href) => new URL('share.html?id=' + encodeURIComponent(id), base).href;

export function openShare({ api, token, chat }) {
  const el = (tag, text, attrs = {}) => { const n = document.createElement(tag); if (text) n.textContent = text; for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const call = async (path, body) => {
    const r = await fetch(api + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Sharing is not available right now.');
    return d;
  };
  const dlg = el('dialog', '', { 'aria-label': 'Share chat', style: 'position:fixed!important;inset:0!important;margin:auto!important;height:fit-content;max-height:90vh;overflow:auto;width:min(460px,92vw);border:1px solid var(--line);border-radius:18px;padding:20px;background:var(--ink-2);color:var(--paper)' });
  const status = el('p', '', { role: 'status' }), list = el('div');
  const make = el('button', 'Create link', { type: 'button', class: 'vs-action' }), close = el('button', 'Close', { type: 'button', class: 'vs-action' });
  dlg.append(el('h2', 'Share this chat'), el('p', 'Anyone with the link can read this chat as it is now. Check it for private details first, including your location or anything quoted from your files.'), make, status, list, close);

  const row = s => {
    const url = shareUrl(s.id), line = el('p'), copy = el('button', 'Copy', { type: 'button', class: 'vs-action' }), off = el('button', 'Turn off', { type: 'button', class: 'vs-action' });
    copy.onclick = async () => { try { await navigator.clipboard.writeText(url); status.textContent = 'Link copied.'; } catch { status.textContent = url; } };
    off.onclick = async () => { off.disabled = true; try { await call('/api/share/revoke', { id: s.id }); line.remove(); status.textContent = 'Link turned off.'; } catch (e) { off.disabled = false; status.textContent = e.message; } };
    line.append(el('a', s.title, { href: url, target: '_blank', rel: 'noopener' }), ' ', copy, ' ', off);
    return line;
  };
  const refresh = async () => { try { list.replaceChildren(...(await call('/api/share')).shares.map(row)); } catch (e) { status.textContent = e.message; } };

  const messages = shareMessages(chat);
  make.disabled = !messages.length;
  if (!messages.length) status.textContent = 'Send a message first, then you can share the chat.';
  make.onclick = async () => {
    make.disabled = true; status.textContent = 'Creating link…';
    try {
      const { id } = await call('/api/share', { title: chat.title || messages[0].content.slice(0, 80), messages });
      status.textContent = shareUrl(id); await refresh();
      try { await navigator.clipboard.writeText(shareUrl(id)); status.textContent = 'Link created and copied.'; } catch { /* the address stays on screen */ }
    } catch (e) { status.textContent = e.message; make.disabled = false; }
  };
  close.onclick = () => dlg.close();
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal(); refresh();
}

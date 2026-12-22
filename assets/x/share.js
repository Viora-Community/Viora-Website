/* "Share chat": makes a read-only link to a copy of the open chat, and lists links so they can be turned off.
   Only message text is sent. Attached files stay on this device. */
export const shareMessages = chat => (chat?.messages || [])
  .filter(m => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
  .map(m => ({ role: m.role, content: m.content }));

export const shareUrl = (id, base = location.href) => new URL('share.html?id=' + encodeURIComponent(id), base).href;

const CSS = `
.share-dlg{position:fixed!important;inset:0!important;margin:auto!important;width:min(440px,92vw);height:fit-content;max-height:88vh;overflow:auto;box-sizing:border-box;padding:22px;border:1px solid var(--line);border-radius:22px;background:var(--ink-2);color:var(--paper);box-shadow:0 24px 70px rgba(20,15,50,.3)}
.share-dlg::backdrop{background:rgba(23,20,31,.45);backdrop-filter:blur(4px)}
.share-dlg h2{margin:0 0 6px;font-size:20px}
.share-dlg p{margin:0 0 14px;font-size:13.5px;line-height:1.55;opacity:.75}
.share-dlg p:empty{display:none}
.share-dlg button{padding:8px 14px;border:1px solid var(--line);border-radius:99px;background:transparent;color:inherit;font:700 13px/1.2 inherit;font-family:inherit;cursor:pointer}
.share-dlg button:disabled{opacity:.45;cursor:default}
.share-dlg .share-main{width:100%;margin-bottom:12px;padding:12px;border-color:transparent;background:var(--accent);color:var(--on-accent);font-size:14px}
.share-dlg [role=status]{word-break:break-all}
.share-row{display:flex;align-items:center;gap:8px;margin-bottom:8px;padding:8px 8px 8px 14px;border:1px solid var(--line);border-radius:14px}
.share-row a{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:inherit;font-weight:600;font-size:13.5px;text-decoration:none}
.share-dlg .share-close{display:block;margin:6px 0 0 auto;border-color:transparent}
`;

export function openShare({ api, token, chat }) {
  const el = (tag, text, attrs = {}) => { const n = document.createElement(tag); if (text) n.textContent = text; for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
  const call = async (path, body) => {
    const r = await fetch(api + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Sharing is not available right now.');
    return d;
  };
  if (!document.getElementById('share-css')) document.head.append(el('style', CSS, { id: 'share-css' }));
  const dlg = el('dialog', '', { 'aria-label': 'Share chat', class: 'share-dlg' });
  const status = el('p', '', { role: 'status' }), list = el('div');
  const make = el('button', 'Create link', { type: 'button', class: 'share-main' }), close = el('button', 'Close', { type: 'button', class: 'share-close' });
  dlg.append(el('h2', 'Share this chat'), el('p', 'Anyone with the link can read this chat as it is now. Check it for private details first, including your location or anything quoted from your files.'), make, status, list, close);

  const row = s => {
    const url = shareUrl(s.id), line = el('div', '', { class: 'share-row' }), copy = el('button', 'Copy', { type: 'button' }), off = el('button', 'Turn off', { type: 'button' });
    copy.onclick = async () => { try { await navigator.clipboard.writeText(url); status.textContent = 'Link copied.'; } catch { status.textContent = url; } };
    off.onclick = async () => { off.disabled = true; try { await call('/api/share/revoke', { id: s.id }); line.remove(); status.textContent = 'Link turned off.'; } catch (e) { off.disabled = false; status.textContent = e.message; } };
    line.append(el('a', s.title, { href: url, target: '_blank', rel: 'noopener' }), copy, off);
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

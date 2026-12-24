/* Chat comforts Community did not have yet: @mention suggestions, a right-click menu, spoilers, keyboard shortcuts
   and "jump to newest". It drives the buttons Community already draws, so permissions stay decided in one place. */

/* ---------- pure helpers (tested in tests/community-extras.test.mjs) ---------- */
/* The "@partial name" being typed right before the cursor, or null. */
export function mentionAt(text, cursor) {
  const match = /(^|\s)@([^\s@][^@\n]{0,30}|)$/.exec(String(text).slice(0, cursor));
  return match ? { start: cursor - match[2].length - 1, query: match[2].toLowerCase() } : null;
}
/* The same escaping the message renderer uses, so a name such as O'Brien is still found. */
const escHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* Previews and notifications must not give a spoiler away. */
export const hideSpoilers = text => String(text ?? '').replace(/\|\|[\s\S]+?\|\|/g, '(spoiler)');
const reEsc = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* Adds spoilers and highlights @names in already-rendered, already-escaped message HTML. Code is left alone. */
export function decorate(html, names = []) {
  const people = names.filter(Boolean).map(escHtml).sort((a, b) => b.length - a.length).map(reEsc);
  const mention = people.length ? new RegExp('(^|[\\s>(])@(' + people.join('|') + ')(?![\\w])', 'gi') : null;
  return String(html).split(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<[^>]+>)/).map((part, i) => {
    if (i % 2) return part;
    return mention ? part.replace(mention, '$1<span class="vc-at">@$2</span>') : part;
  }).join('').split(/(<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>)/).map((part, i) => i % 2 ? part
    : part.replace(/\|\|((?:(?!\|\||<\/?(?:p|li|td|th|h\d)\b).)+?)\|\|/g, '<span class="vc-spoiler" tabindex="0" role="button" aria-label="Spoiler, select to show">$1</span>')).join('');
}
/* Wraps the selection in a markdown mark, or removes it if it is already there. */
export function wrap(text, start, end, mark) {
  const inner = text.slice(start, end), n = mark.length;
  if (text.slice(start - n, start) === mark && text.slice(end, end + n) === mark)
    return { text: text.slice(0, start - n) + inner + text.slice(end + n), start: start - n, end: end - n };
  return { text: text.slice(0, start) + mark + inner + mark + text.slice(end), start: start + n, end: end + n };
}

const SHORTCUTS = [
  ['Ctrl / ⌘ + K', 'Jump to any channel or person'], ['Alt + ↑ / ↓', 'Previous or next chat'], ['Alt + Shift + ↑ / ↓', 'Previous or next unread chat'],
  ['↑ in an empty box', 'Edit your last message'], ['Esc', 'Cancel a reply'], ['Ctrl / ⌘ + B or I', 'Bold or italic'],
  ['Shift + Enter', 'New line'], ['||text||', 'Hide as a spoiler'], ['Ctrl / ⌘ + /', 'This list']
];

/* ---------- page behaviour ---------- */
export function initExtras(app) {
  const { state, ic, esc } = app;
  const $ = selector => document.querySelector(selector);
  const box = () => $('#composer-input');
  const touched = () => box()?.dispatchEvent(new Event('input', { bubbles: true }));

  /* @mention suggestions */
  let found = [], picked = 0;
  const closeMentions = () => { found = []; $('#vx-mentions')?.remove(); };
  function paintMentions() {
    const input = box(), at = input && mentionAt(input.value, input.selectionStart);
    found = at ? app.people().filter(p => p.name.toLowerCase().startsWith(at.query) || p.name.toLowerCase().includes(' ' + at.query)).slice(0, 6) : [];
    // A finished "@Name " needs no more help.
    if (!found.length || found.some(p => p.name.toLowerCase() + ' ' === at.query)) return closeMentions();
    picked = Math.min(picked, found.length - 1);
    let list = $('#vx-mentions');
    if (!list) { list = document.createElement('div'); list.id = 'vx-mentions'; list.className = 'vx-mentions'; list.setAttribute('role', 'listbox'); $('#composer-form').append(list); }
    list.innerHTML = found.map((p, i) => `<button type="button" role="option" aria-selected="${i === picked}" data-i="${i}">${app.avatar(p, 'sm')}<span>${esc(p.name)}</span></button>`).join('');
    const ai = $('#ai-menu'); if (ai) ai.hidden = true;
  }
  function chooseMention(i) {
    const input = box(), at = input && mentionAt(input.value, input.selectionStart), person = found[i];
    if (!at || !person) return;
    input.setRangeText('@' + person.name + ' ', at.start, input.selectionStart, 'end');
    closeMentions(); input.focus(); touched();
  }

  /* right-click / long-press menu */
  const closeMenu = () => $('.vx-menu')?.remove();
  function openMenu(x, y, items, extra = '') {
    closeMenu(); app.closePops();
    if (!items.length && !extra) return;
    const menu = document.createElement('div');
    menu.className = 'vx-menu'; menu.setAttribute('role', 'menu');
    menu.innerHTML = extra + items.map((item, i) => `<button type="button" role="menuitem" data-i="${i}"${item.danger ? ' class="danger"' : ''}>${item.svg ?? ic(item.icon)}<span>${esc(item.label)}</span></button>`).join('');
    document.body.append(menu);
    const { width, height } = menu.getBoundingClientRect();
    menu.style.left = Math.max(8, Math.min(innerWidth - width - 8, x)) + 'px';
    menu.style.top = Math.max(8, Math.min(innerHeight - height - 8, y)) + 'px';
    menu.addEventListener('click', event => {
      const row = event.target.closest('[data-i]');
      if (row) { closeMenu(); items[Number(row.dataset.i)].run(); }
      else if (event.target.closest('[data-act="react"]')) setTimeout(closeMenu);
    });
    menu.querySelector('button')?.focus({ preventScroll: true });
  }
  function messageMenu(node, x, y) {
    const id = node.dataset.mid, message = state.messages.find(m => m.id === id);
    if (!message || message.deleted) return;
    const items = [...node.querySelectorAll('.vc-msg-actions button[data-act]:not([data-act="react-menu"])')].map(button => ({
      label: button.title || button.getAttribute('aria-label') || 'Action', svg: button.querySelector('svg')?.outerHTML || '',
      danger: button.dataset.act === 'delete-message', run: () => button.click()
    }));
    const emojis = `<div class="vx-emojis">${app.reactions.slice(0, 6).map(e => `<button type="button" data-act="react" data-mid="${esc(id)}" data-emoji="${esc(e)}" aria-label="React with ${esc(e)}">${e}</button>`).join('')}</div>`;
    openMenu(x, y, items, emojis);
  }
  function chatMenu(row, x, y) {
    const id = row.dataset.id, channel = row.dataset.act === 'open-channel';
    openMenu(x, y, [
      { label: 'Open', icon: channel ? 'hash' : 'send', run: () => row.click() },
      { label: 'Mark as read', icon: 'check', run: () => app.markScopeRead(channel ? 'channel' : 'dm', id) },
      { label: app.isMuted(id) ? 'Unmute' : 'Mute', icon: app.isMuted(id) ? 'bell' : 'belloff', run: () => app.toggleMute(id) }
    ]);
  }
  function menuFor(target, x, y) {
    const message = target.closest('.vc-msg[data-mid]');
    if (message) { messageMenu(message, x, y); return true; }
    const row = target.closest('[data-act="open-channel"][data-id], [data-act="open-dm"][data-id]');
    if (row) { chatMenu(row, x, y); return true; }
    return false;
  }
  document.addEventListener('contextmenu', event => {
    // Keep the browser's own menu for links, pictures, text boxes and selected text.
    if (event.target.closest('a, img, video, input, textarea') || String(getSelection()).trim()) return;
    if (menuFor(event.target, event.clientX, event.clientY)) event.preventDefault();
  });
  document.addEventListener('scroll', () => closeMenu(), true);

  
  document.addEventListener('pointerdown', event => { if (!event.target.closest('.vx-menu')) closeMenu(); });
  document.addEventListener('click', event => {
    const mention = event.target.closest('#vx-mentions [data-i]');
    if (mention) return chooseMention(Number(mention.dataset.i));
    const spoiler = event.target.closest('.vc-spoiler');
    if (spoiler) spoiler.classList.add('shown');
    if (event.target.closest('.vx-newest')) { const scroller = $('#chat-scroll'); if (scroller) scroller.scrollTop = scroller.scrollHeight; }
  });
  document.addEventListener('input', event => { if (event.target.id === 'composer-input') { picked = 0; paintMentions(); } });

  /* keyboard: captured first so Enter picks a suggestion instead of sending */
  function help() {
    app.openModal({ title: 'Keyboard shortcuts', subtitle: 'For computers and tablets with a keyboard', html: `<dl class="vx-keys">${SHORTCUTS.map(([keys, what]) => `<dt><kbd>${esc(keys)}</kbd></dt><dd>${esc(what)}</dd>`).join('')}</dl>` });
  }
  function step(direction, unreadOnly) {
    if (document.querySelector('[aria-modal="true"]')) return;
    const rows = [...document.querySelectorAll('#side-scroll [data-act="open-channel"][data-id], #side-scroll [data-act="open-dm"][data-id]')];
    if (!rows.length) return;
    const here = state.view.channelId || state.view.dmId, at = rows.findIndex(row => row.dataset.id === here);
    for (let n = 1; n <= rows.length; n++) {
      const row = rows[((at < 0 ? (direction > 0 ? -1 : 0) : at) + n * direction + rows.length * 2) % rows.length];
      if (!unreadOnly || row.querySelector('.vc-badge')) return row.click();
    }
  }
  document.addEventListener('keydown', event => {
    const inBox = event.target.id === 'composer-input', mod = event.ctrlKey || event.metaKey;
    if (event.isComposing) return;
    // The list can outlive what opened it: the cursor moved, or the chat (and its message box) changed.
    if (found.length && (!$('#vx-mentions') || !inBox || !mentionAt(event.target.value, event.target.selectionStart))) closeMentions();
    if (inBox && found.length) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); event.stopImmediatePropagation(); picked = (picked + (event.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; return paintMentions(); }
      if (event.key === 'Enter' || event.key === 'Tab') { event.preventDefault(); event.stopImmediatePropagation(); return chooseMention(picked); }
      if (event.key === 'Escape') { event.stopImmediatePropagation(); return closeMentions(); }
    }
    if (event.key === 'Escape' && $('.vx-menu')) { event.stopImmediatePropagation(); return closeMenu(); }
    if (mod && event.key === '/') { event.preventDefault(); return help(); }
    if (event.altKey && !mod && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) { event.preventDefault(); return step(event.key === 'ArrowDown' ? 1 : -1, event.shiftKey); }
    if (!inBox) return;
    const input = event.target;
    if (event.key === 'Escape' && (state.replyTo || state.threadId)) { event.stopImmediatePropagation(); return app.cancelReply(); }
    if (event.key === 'ArrowUp' && !input.value && !event.shiftKey) {
      const last = [...document.querySelectorAll('.vc-msg.own [data-act="edit-message"]')].pop();
      if (last) { event.preventDefault(); last.click(); }
    }
    if (mod && !event.altKey && (event.key.toLowerCase() === 'b' || event.key.toLowerCase() === 'i')) {
      event.preventDefault();
      const next = wrap(input.value, input.selectionStart, input.selectionEnd, event.key.toLowerCase() === 'b' ? '**' : '_');
      input.value = next.text; input.setSelectionRange(next.start, next.end); touched();
    }
    // Enter on an on-screen keyboard is left to the existing handler.
  }, true);
  document.addEventListener('keydown', event => { if ((event.key === 'Enter' || event.key === ' ') && event.target.classList?.contains('vc-spoiler')) { event.preventDefault(); event.target.classList.add('shown'); } });

  /* "jump to newest" while reading older messages */
  document.addEventListener('scroll', event => {
    const scroller = event.target;
    if (scroller.id !== 'chat-scroll') return;
    const away = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight > 400;
    let button = $('.vx-newest');
    if (!button && away) { button = document.createElement('button'); button.type = 'button'; button.className = 'vx-newest'; button.textContent = 'Jump to newest ↓'; $('#composer-form')?.append(button); }
    if (button) button.hidden = !away;
  }, true);

  return { help };
}

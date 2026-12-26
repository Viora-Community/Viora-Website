/* Prompt library: prompts the person saves and reuses from the message box. Stored on this device, per account. */
const MAX_ITEMS = 100, MAX_CHARS = 4000;

export function createPromptStore(storage, owner = '') {
  const key = 'viora_prompts_' + owner;
  const list = () => { try { const v = JSON.parse(storage.getItem(key) || '[]'); return Array.isArray(v) ? v.filter(p => p && p.id && p.text) : []; } catch { return []; } };
  const write = items => { try { storage.setItem(key, JSON.stringify(items)); return true; } catch { return false; } };
  return {
    list,
    /* Adds, or updates when the id exists. Returns false when there is nothing to save or no room. */
    save({ id, title, text }) {
      text = String(text || '').trim().slice(0, MAX_CHARS); if (!text) return false;
      title = String(title || '').trim().slice(0, 80) || text.split('\n')[0].slice(0, 60);
      const items = list(), at = items.findIndex(p => p.id === id);
      if (at >= 0) items[at] = { id, title, text };
      else if (items.length >= MAX_ITEMS) return false;
      else items.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), title, text });
      return write(items);
    },
    remove: id => write(list().filter(p => p.id !== id))
  };
}
export const matchPrompts = (items, query) => { const q = String(query || '').trim().toLowerCase(); return q ? items.filter(p => (p.title + ' ' + p.text).toLowerCase().includes(q)) : items; };

/* The dialog. `input` is the message box. */
export function openPromptLibrary({ store, input }) {
  document.getElementById('prompt-lib')?.remove();
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const dialog = el('dialog', { id: 'prompt-lib' }), body = el('div', { className: 'pl-body' });
  dialog.setAttribute('aria-label', 'Prompt library');
  const close = el('button', { type: 'button', className: 'pl-btn', textContent: 'Close', onclick: () => dialog.close() });
  dialog.append(el('div', { className: 'pl-head' }, el('h2', { textContent: 'Prompt library' }), close), body);

  const use = text => {
    if (input.value.trim() !== text) input.value = input.value.trim() ? input.value.replace(/\s+$/, '') + '\n\n' + text : text;
    dialog.close(); input.dispatchEvent(new Event('input', { bubbles: true })); input.focus();
  };
  const edit = (p = { text: input.value }) => {
    const title = el('input', { value: p.title || '', placeholder: 'Name (optional)', maxLength: 80 }), text = el('textarea', { value: p.text || '', rows: 7, placeholder: 'Write the prompt', maxLength: MAX_CHARS });
    title.setAttribute('aria-label', 'Prompt name'); text.setAttribute('aria-label', 'Prompt text');
    const note = el('p', { className: 'pl-note' }); note.setAttribute('role', 'alert');
    body.replaceChildren(title, text, note, el('div', { className: 'pl-row' },
      el('button', { type: 'button', className: 'pl-btn pl-main', textContent: 'Save', onclick: () => { if (store.save({ id: p.id, title: title.value, text: text.value })) show(); else note.textContent = text.value.trim() ? 'Could not save. The library may be full.' : 'Write the prompt first.'; } }),
      el('button', { type: 'button', className: 'pl-btn', textContent: 'Cancel', onclick: () => show() })));
    text.focus();
  };
  const show = () => {
    const all = store.list(), search = el('input', { type: 'search', placeholder: 'Search prompts' }), rows = el('ul');
    search.setAttribute('aria-label', 'Search prompts');
    const draw = () => {
      const found = matchPrompts(all, search.value);
      rows.replaceChildren(...found.map(p => el('li', {},
        el('button', { type: 'button', className: 'pl-use', onclick: () => use(p.text) }, el('b', { textContent: p.title }), el('span', { textContent: p.text })),
        el('button', { type: 'button', className: 'pl-btn', textContent: 'Edit', onclick: () => edit(p) }),
        el('button', { type: 'button', className: 'pl-btn', textContent: 'Delete', onclick: () => { if (confirm('Delete “' + p.title + '”?')) { store.remove(p.id); show(); } } }))));
      if (!found.length) rows.append(el('li', { className: 'pl-note', textContent: all.length ? 'No prompts match.' : 'No saved prompts yet. Add one you use often.' }));
    };
    search.oninput = draw;
    body.replaceChildren(el('div', { className: 'pl-row' },
      el('button', { type: 'button', className: 'pl-btn pl-main', textContent: 'New prompt', onclick: () => edit({ text: '' }) }),
      ...(input.value.trim() ? [el('button', { type: 'button', className: 'pl-btn', textContent: 'Save current message', onclick: () => edit() })] : [])), search, rows);
    draw();
  };
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog); show(); dialog.showModal();
}

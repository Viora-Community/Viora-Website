/**
 * Viora AI — icon set and emoji replacement.
 * ic(name) returns an inline SVG. startDeemoji() swaps any emoji that shows up on the page for the
 * matching icon (or drops it), so the Viora tab, its Notebook and Settings never show emoji.
 */
const P = {
  link: 'M10 13a5 5 0 007.07 0l3-3a5 5 0 00-7.07-7.07l-1 1M14 11a5 5 0 00-7.07 0l-3 3a5 5 0 007.07 7.07l1-1',
  note: 'M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8zM14 3v5h5M9 13h6M9 17h6',
  clipboard: 'M9 4h6v3H9zM8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-2M8 12h8M8 16h5',
  cap: 'M2 9l10-5 10 5-10 5zM6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5',
  help: 'M12 22a10 10 0 100-20 10 10 0 000 20zM9.5 9a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17h.01',
  scissors: 'M6 9a3 3 0 100-6 3 3 0 000 6zM6 21a3 3 0 100-6 3 3 0 000 6zM20 4L8.1 15.9M14.5 14.5L20 20M8.1 8.1L12 12',
  clock: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
  check: 'M5 12l5 5L20 7',
  scale: 'M12 3v18M5 21h14M5 7l-3 8a4 4 0 006 0zM19 7l-3 8a4 4 0 006 0zM5 7h14',
  mail: 'M3 5h18v14H3zM3 7l9 7 9-7',
  globe: 'M12 22a10 10 0 100-20 10 10 0 000 20zM2 12h20M12 2a15 15 0 010 20M12 2a15 15 0 000 20',
  search: 'M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  speaker: 'M11 5L6 9H2v6h4l5 4zM15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z',
  download: 'M12 3v12M7 11l5 5 5-5M4 21h16',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  undo: 'M3 7v6h6M3 13a9 9 0 105-8.5',
  regen: 'M20 11a8 8 0 1 1-2.34-5.66L20 8M20 3v5h-5',
  plus: 'M12 5v14M5 12h14',
  layers: 'M12 2l10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5',
  stop: 'M6 6h12v12H6z',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  bot: 'M12 8V4M8 4h8M5 8h14a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2v-8a2 2 0 012-2zM9 14h.01M15 14h.01',
  folder: 'M3 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2z',
  home: 'M3 11l9-8 9 8M5 10v10h14V10',
  chat: 'M21 12a8 8 0 01-11.6 7.1L3 21l1.9-6.4A8 8 0 1121 12z',
  /* Lucide "book-open": the Notebooks identity (sidebar, library header, notebook covers). */
  notebooks: 'M12 7v14M3 18a1 1 0 01-1-1V4a1 1 0 011-1h5a4 4 0 014 4 4 4 0 014-4h5a1 1 0 011 1v13a1 1 0 01-1 1h-6a3 3 0 00-3 3 3 3 0 00-3-3z',
  plugins: 'M9 3v3a2 2 0 01-2 2H4v4h3a2 2 0 012 2 2 2 0 01-2 2H4v4h5v-3a2 2 0 012-2 2 2 0 012 2v3h5v-5h-3a2 2 0 01-2-2 2 2 0 012-2h3V8h-5V5a2 2 0 00-2-2H9z',
  book: 'M4 5a2 2 0 012-2h5v18H6a2 2 0 01-2-2zM20 5a2 2 0 00-2-2h-5v18h5a2 2 0 002-2z',
  plug: 'M9 2v6M15 2v6M6 8h12v4a6 6 0 01-12 0zM12 18v4',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
  send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  close: 'M6 6l12 12M18 6L6 18',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  bookmark: 'M6 4h12v17l-6-4-6 4z',
  phone: 'M5 4h4l2 5-3 2a12 12 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  phonedown: 'M3 15c5-6 13-6 18 0l-2 3-4-2v-3a12 12 0 0 0-6 0v3l-4 2z',
  video: 'M3 6h12v12H3zM15 10l6-4v12l-6-4',
  videooff: 'M9 6h6v6m0 4v2H3V6h2M15 10l6-4v12l-4-3M3 3l18 18',
  micoff: 'M9 9v3a3 3 0 0 0 5 2M15 10V6a3 3 0 0 0-6-1M5 11a7 7 0 0 0 11 6m3-4v-2M12 18v3M4 4l16 16',
  screen: 'M3 4h18v12H3zM8 20h8M12 16v4',
  minimize: 'M4 14h6v6M20 10h-6V4M14 10l6-6M4 20l6-6',
  belloff: 'M6 16V11a6 6 0 0 1 9-5M18 10v6l2 2H4M10 21h4M4 4l16 16',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  panel: 'M3 4h18v16H3zM9 4v16',
  back: 'M19 12H5M11 6l-6 6 6 6',
  notebook: 'M6 3h12a1 1 0 011 1v16a1 1 0 01-1 1H6zM6 3v18M10 8h6M10 12h6',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  terminal: 'M4 17l6-6-6-6M12 19h8',
  chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  target: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 18a6 6 0 100-12 6 6 0 000 12zM12 14a2 2 0 100-4 2 2 0 000 4z',
  shield: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z',
  camera: 'M4 7h3l2-3h6l2 3h3v13H4zM12 17a4 4 0 100-8 4 4 0 000 8z',
  warn: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  star: 'M12 2l3 7 7 .6-5.3 4.7 1.6 7.2L12 17.8 5.7 21.5l1.6-7.2L2 9.6 9 9z',
  heart: 'M12 21s-8-5.3-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 10c0 5.7-8 11-8 11z',
  logout: 'M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9',
  planner: 'M3 6a2 2 0 012-2h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2zM3 10h18M8 2v4M16 2v4M9 16l2 2 4-4',
  keyboard: 'M2 6h20v12H2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10',
  sliders: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  palette: 'M12 3a9 9 0 100 18c1.1 0 1.8-.9 1.8-1.9 0-.5-.2-.9-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 004-4c0-4.4-4-7.7-9-7.7zM7.5 11.5h.01M10 7.5h.01M15 7.5h.01',
  lock: 'M5 11h14v10H5zM8 11V7a4 4 0 118 0v4M12 15v2',
  key: 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 11-7.8 7.8 5.5 5.5 0 017.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4',
  info: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 16v-4M12 8h.01',
  database: 'M12 8c4.4 0 8-1.3 8-3s-3.6-3-8-3-8 1.3-8 3 3.6 3 8 3zM4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  mic: 'M12 15a3 3 0 003-3V6a3 3 0 00-6 0v6a3 3 0 003 3zM19 11a7 7 0 01-14 0M12 18v4M8 22h8',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  caret: 'M6 9l6 6 6-6',
  paperclip: 'M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48',
  smile: 'M12 22a10 10 0 100-20 10 10 0 000 20zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01',
  reply: 'M9 17l-5-5 5-5M4 12h11a4 4 0 014 4v3',
  pin: 'M9 4h6l-1 6 3 3v2H7v-2l3-3zM12 15v5',
  bug: 'M8 2l1.88 1.88M14.12 3.88L16 2M9 7.13v-1a3.003 3.003 0 116 0v1M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 014-4h4a4 4 0 014 4v3c0 3.3-2.7 6-6 6zM12 20v-9M6.53 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21c0-2.1 1.7-3.9 3.8-4M20.97 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M17.2 17c2.1.1 3.8 1.9 3.8 4',
  flame: 'M12 2c1 3.2 4.5 5.4 4.5 10a4.5 4.5 0 01-9 0c0-1.7.7-2.8 1.5-3.8.3 1.4 1 2 1.8 2.3C10.2 7.8 10.8 4.6 12 2zM12 21a2.8 2.8 0 01-2.8-2.8c0-1.6 1.2-2.4 2.8-4 1.6 1.6 2.8 2.4 2.8 4A2.8 2.8 0 0112 21z',
  bell: 'M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M16 3.1a4 4 0 010 7.8M18 14.5a7 7 0 014 6.5',
  hash: 'M5 9h14M5 15h14M10 4L8 20M16 4l-2 16',
  megaphone: 'M3 11v2a1 1 0 001 1h3l9 5V5l-9 5H4a1 1 0 00-1 1zM19 9a4 4 0 010 6M7 14l1 6h3l-1-5',
  dot: 'M12 12h.01',
  code: 'M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.3 1 2.1h5c0-.8.4-1.6 1-2.1A6 6 0 0012 3z',
  cart: 'M3 4h2l2.4 11h10.2L20 8H6.2M9 20a1 1 0 100-2 1 1 0 000 2zM17 20a1 1 0 100-2 1 1 0 000 2z',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14'
};
export const ICON_NAMES = Object.keys(P);

export function ic(name, cls = '') {
  const d = P[name] || P.dot;
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" width="1.1em" height="1.1em" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
}

// emoji / pictograph -> icon name ('' means drop it)
const MAP = {
  '🔗': 'link', '📝': 'note', '📋': 'clipboard', '🎓': 'cap', '❓': 'help', '❔': 'help', '✂': 'scissors', '🕒': 'clock', '⏰': 'clock', '⏱': 'clock',
  '✅': 'check', '✔': 'check', '☑': 'check', '⚖': 'scale', '✉': 'mail', '📧': 'mail', '📰': 'note', '📄': 'note', '📃': 'note', '📑': 'note',
  '🌐': 'globe', '🔍': 'search', '🔎': 'search', '👁': 'eye', '🔊': 'speaker', '🔈': 'speaker', '✨': 'sparkle', '✦': 'sparkle', '🧠': 'sparkle',
  '🧪': 'sparkle', '🎨': 'sparkle', '💡': 'sparkle', '✎': 'edit', '✏': 'edit', '⬇': 'download', '📥': 'download', '📤': 'upload', '↶': 'undo',
  '＋': 'plus', '▤': 'layers', '■': 'stop', '⏹': 'stop', '⚡': 'bolt', '🚀': 'bolt', '🤖': 'bot', '📁': 'folder', '📂': 'folder', '🏠': 'home',
  '💬': 'chat', '📚': 'book', '📖': 'book', '🔌': 'plug', '🧩': 'plug', '👤': 'user', '⚙': 'gear', '🛠': 'gear', '🔧': 'gear', '💻': 'terminal',
  '📊': 'chart', '📈': 'chart', '🎯': 'target', '🛡': 'shield', '📷': 'camera', '📸': 'camera', '⚠': 'warn', '⭐': 'star', '★': 'star', '❤': 'heart',
  '❌': 'close', '✖': 'close', '🗑': 'trash', '📎': 'link', '📌': 'dot'
};
const KEEP = /^[\u00A9\u00AE\u2122\u2139\u2194-\u21AA]/;
const EMOJI = /(?:\p{Extended_Pictographic}|[✦✎⬇↶＋▤■])(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*|[0-9#*]\uFE0F?\u20E3/gu;

/** Pure: split text into [{ text } | { icon }] pieces (icon '' = removed). */
export function splitEmoji(text) {
  const out = [];
  let last = 0;
  const s = String(text ?? '');
  for (const m of s.matchAll(EMOJI)) {
    if (KEEP.test(m[0]) && !MAP[m[0].replace(/\uFE0F/g, '')]) continue;
    if (m.index > last) out.push({ text: s.slice(last, m.index) });
    const base = m[0].replace(/\uFE0F/g, '');
    out.push({ icon: MAP[base] ?? MAP[[...base][0]] ?? '' });
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'CODE', 'PRE', 'svg', 'SVG', 'NOSCRIPT']);
function skipNode(n) {
  for (let e = n.parentElement; e; e = e.parentElement) {
    if (SKIP.has(e.tagName) || e.isContentEditable || e.hasAttribute?.('data-keep-emoji')) return true;
  }
  return false;
}

function fixText(node) {
  const v = node.nodeValue;
  if (!v || !/[^\u0000-\u00A8]/.test(v)) return;
  const parts = splitEmoji(v);
  if (parts.length === 1 && parts[0].text !== undefined) return;
  if (skipNode(node)) return;
  const frag = document.createDocumentFragment();
  for (const p of parts) {
    if (p.text !== undefined) frag.append(document.createTextNode(p.text));
    else if (p.icon) {
      const t = document.createElement('template');
      t.innerHTML = ic(p.icon);
      frag.append(t.content.firstChild);
    }
  }
  node.replaceWith(frag);
}

function sweep(root) {
  if (root.nodeType === 3) return fixText(root);
  if (root.nodeType !== 1) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const list = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) list.push(n);
  list.forEach(fixText);
}

export function startDeemoji(root = document.documentElement) {
  sweep(root);
  const pending = new Set();
  let queued = false;
  const flush = () => { queued = false; const items = [...pending]; pending.clear(); items.forEach((n) => { if (n.isConnected) sweep(n); }); };
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'characterData') pending.add(m.target);
      else m.addedNodes.forEach((n) => pending.add(n));
    }
    if (!queued) { queued = true; requestAnimationFrame(flush); }
  }).observe(root, { childList: true, subtree: true, characterData: true });
}

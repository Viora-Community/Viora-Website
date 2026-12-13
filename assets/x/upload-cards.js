/* Preview cards for attachments: one look per kind of file, so an upload is recognisable at a glance. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const TYPES = [
  ['pdf', 'PDF', /^pdf$/],
  ['doc', 'Document', /^(docx?|odt|rtf)$/],
  ['sheet', 'Spreadsheet', /^(xlsx?|csv|tsv|ods)$/],
  ['slides', 'Slides', /^(pptx?|odp)$/],
  ['code', 'Code', /^(js|mjs|cjs|ts|jsx|tsx|py|java|c|h|cpp|cs|go|rs|rb|php|swift|kt|html|css|scss|json|xml|ya?ml|toml|sh|sql)$/],
  ['text', 'Text', /^(txt|md|log)$/],
];
const NAMED = { image: 'Image', video: 'Video', audio: 'Audio', web: 'Web page' };

/* kind is what the upload was recognised as; for plain files the extension decides the look. */
export function typeOf(name, kind) {
  const ext = String(name || '').includes('.') ? String(name).split('.').pop().toLowerCase() : '';
  const short = ext.slice(0, 4).toUpperCase();
  if (NAMED[kind]) return { type: kind, label: NAMED[kind], ext: short };
  const hit = TYPES.find(t => t[2].test(ext));
  return hit ? { type: hit[0], label: hit[1], ext: short } : { type: 'file', label: 'File', ext: short || 'FILE' };
}

const svg = body => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const GLYPH = {
  image: svg('<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 4 4 3-3 4 4"/>'),
  video: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z" fill="currentColor"/>'),
  audio: svg('<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>'),
  web: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>'),
  page: svg('<path d="M6 3h8l5 5v11a2 2 0 01-2 2H6a2 2 0 01-2-2V5a2 2 0 012-2z"/><path d="M14 3v5h5"/>'),
};

/* o: name, kind, thumb (image URL), icon (site icon HTML), meta, state ('ready'|'busy'|'failed'), note, remove (button HTML), tag */
export function card(o) {
  const t = typeOf(o.name, o.kind), state = o.state || 'ready';
  const art = o.thumb ? `<img src="${esc(o.thumb)}" alt="">`
    : o.icon ? `<span class="up-glyph">${o.icon}</span>`
      : `<span class="up-glyph">${GLYPH[t.type] || GLYPH.page}${GLYPH[t.type] ? '' : `<b>${esc(t.ext)}</b>`}</span>`;
  const over = state === 'busy' ? '<span class="up-over"><i class="spin"></i></span>'
    : state === 'failed' ? '<span class="up-over up-bad">!</span>'
      : t.type === 'video' && o.thumb ? '<span class="up-over up-play"><i></i></span>' : '';
  const sub = [t.label, o.meta].filter(Boolean).join(' · ');
  const tag = o.tag || 'span';
  return `<${tag} class="up-card up-${t.type} ${state}" title="${esc(o.name)}"${state === 'ready' ? '' : ' role="status"'}><span class="up-art">${art}${over}</span><span class="up-info"><span class="up-name">${esc(o.name)}</span><small>${esc(sub)}</small>${o.note ? `<small class="up-note">${esc(o.note)}</small>` : ''}</span>${o.remove || ''}</${tag}>`;
}

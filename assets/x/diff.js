/* Word-by-word comparison of an original text and its rewrite, for the Humanizer's "Show changes" view. */
const MAX_CELLS = 36e6; // about 6,000 words on each side
const tokens = text => String(text).match(/\s+|[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*|[^\s\p{L}\p{N}]/gu) || [];
const space = t => /^\s+$/.test(t);
const same = (x, y) => x === y || (space(x) && space(y));

/** [{ type: 'same' | 'del' | 'add', text }] or null when the texts are too long to compare. */
export function diffWords(before, after) {
  const a = tokens(before), b = tokens(after);
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && same(a[start], b[start])) start++;
  while (endA > start && endB > start && same(a[endA - 1], b[endB - 1])) { endA--; endB--; }
  const n = endA - start, m = endB - start, w = m + 1;
  if ((n + 1) * w > MAX_CELLS) return null;
  const best = new Uint16Array((n + 1) * w); // longest shared run of tokens from each point to the end
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
    best[i * w + j] = same(a[start + i], b[start + j]) ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
  const ops = b.slice(0, start).map(t => ['same', t, t]);
  for (let i = 0, j = 0; i < n || j < m;) {
    if (i < n && j < m && same(a[start + i], b[start + j])) { ops.push(['same', a[start + i], b[start + j]]); i++; j++; }
    else if (j >= m || (i < n && best[(i + 1) * w + j] >= best[i * w + j + 1])) ops.push(['del', a[start + i++]]);
    else ops.push(['add', b[start + j++]]);
  }
  for (const t of b.slice(endB)) ops.push(['same', t, t]);

  /* Neighbouring edits are shown as one "old words, new words" pair; a lone space between them does not split it. */
  const out = []; let del = '', add = '';
  const push = (type, text) => { if (!text) return; const last = out[out.length - 1]; if (last?.type === type) last.text += text; else out.push({ type, text }); };
  const flush = () => { push('del', del); push('add', add); del = add = ''; };
  ops.forEach(([type, text, now], k) => {
    if (type === 'del') del += text;
    else if (type === 'add') add += text;
    else if ((del || add) && space(text) && ops[k + 1] && ops[k + 1][0] !== 'same') { del += text; add += now; }
    else { flush(); push('same', now); }
  });
  flush();
  return out;
}
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Safe HTML for the changes view, plus how many words were added and removed. */
export function changesHtml(before, after) {
  const parts = diffWords(before, after);
  if (!parts) return { html: '<p>These texts are too long to compare word by word.</p>', added: 0, removed: 0 };
  const words = type => parts.filter(p => p.type === type).reduce((n, p) => n + (p.text.match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) || []).length, 0);
  const tag = { del: 'del', add: 'ins' };
  return { html: parts.map(p => tag[p.type] ? `<${tag[p.type]}>${esc(p.text)}</${tag[p.type]}>` : esc(p.text)).join(''), added: words('add'), removed: words('del') };
}

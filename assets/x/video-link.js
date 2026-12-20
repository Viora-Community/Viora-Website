/* Online video links: recognise them, play them, and give Viora what it can honestly know about them.

   Three kinds of link are understood:
     - YouTube and Vimeo pages: shown in an embedded player; Viora receives the title, the channel and, when the
       Viora server provides one (POST /api/video, see docs/API.md), the transcript. Without a transcript Viora is told
       plainly that it cannot see the video, so it never invents what happens in it.
     - Direct video files (https .mp4 / .m4v / .webm): downloaded in the browser (when the host allows it) and sent
       through the same frame analysis as an uploaded video.
   Only ids and hashes that pass strict checks are ever put into an embed address, so a pasted link can never inject
   markup or point the player at another site. */

const YT_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const VIMEO_HOSTS = new Set(['vimeo.com', 'www.vimeo.com', 'player.vimeo.com']);
const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const DIRECT_EXT = /\.(mp4|m4v|webm)$/i;
export const PROVIDER_NAMES = { youtube: 'YouTube', vimeo: 'Vimeo', direct: 'Video file' };

/** "90", "90s", "1m30s", "1h2m3s" -> seconds (0 when it is not a plain time). */
export function parseStart(value) {
  const s = String(value || '').trim().toLowerCase();
  if (/^\d{1,6}$/.test(s)) return Number(s);
  const m = /^(?:(\d{1,3})h)?(?:(\d{1,3})m)?(?:(\d{1,6})s)?$/.exec(s);
  if (!m || !(m[1] || m[2] || m[3])) return 0;
  return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
}

function parseUrlStrict(input) {
  let u;
  try { u = new URL(String(input || '').trim()); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (!u.hostname || u.username || u.password) return null;
  return u;
}

/** Recognise a video link. Returns { provider, id, hash?, start, url } or null for anything else. */
export function parseVideoUrl(input) {
  const u = parseUrlStrict(input);
  if (!u) return null;
  const host = u.hostname.toLowerCase(), parts = u.pathname.split('/').filter(Boolean);

  if (host === 'youtu.be') {
    const id = parts[0];
    return YT_ID.test(id || '') ? { provider: 'youtube', id, start: parseStart(u.searchParams.get('t') || u.searchParams.get('start')), url: u.href } : null;
  }
  if (YT_HOSTS.has(host)) {
    let id = '';
    if (parts[0] === 'watch') id = u.searchParams.get('v') || '';
    else if (['shorts', 'embed', 'live', 'v'].includes(parts[0])) id = parts[1] || '';
    return YT_ID.test(id) ? { provider: 'youtube', id, start: parseStart(u.searchParams.get('t') || u.searchParams.get('start')), url: u.href } : null;
  }
  if (VIMEO_HOSTS.has(host)) {
    // vimeo.com/123456789, vimeo.com/123456789/abcdef1234 (unlisted), player.vimeo.com/video/123456789?h=abcdef1234
    const at = parts.findIndex(p => /^\d{6,12}$/.test(p));
    if (at < 0) return null;
    const next = parts[at + 1] || '', hash = /^[0-9a-f]{8,16}$/i.test(next) ? next : (/^[0-9a-f]{8,16}$/i.test(u.searchParams.get('h') || '') ? u.searchParams.get('h') : '');
    return { provider: 'vimeo', id: parts[at], ...(hash ? { hash } : {}), start: 0, url: u.href };
  }
  if (u.protocol === 'https:' && DIRECT_EXT.test(u.pathname)) return { provider: 'direct', id: '', start: 0, url: u.href };
  return null;
}

/** The address Viora and the person both see for this video. */
export function canonicalUrl(v) {
  if (!v) return '';
  if (v.provider === 'youtube') return 'https://www.youtube.com/watch?v=' + v.id;
  if (v.provider === 'vimeo') return 'https://vimeo.com/' + v.id + (v.hash ? '/' + v.hash : '');
  return v.url;
}

/** Address for an <iframe> player, built only from validated parts. null for direct files (those use <video>). */
export function embedUrl(v) {
  if (!v) return null;
  if (v.provider === 'youtube' && YT_ID.test(v.id)) return 'https://www.youtube-nocookie.com/embed/' + v.id + '?rel=0' + (v.start > 0 ? '&start=' + Math.floor(v.start) : '');
  if (v.provider === 'vimeo' && /^\d{6,12}$/.test(v.id)) return 'https://player.vimeo.com/video/' + v.id + '?dnt=1' + (v.hash && /^[0-9a-f]{8,16}$/i.test(v.hash) ? '&h=' + v.hash : '');
  return null;
}

/** First video link in a piece of text (a message being typed), or null. */
export function findVideoLink(text) {
  for (const m of String(text || '').match(/https?:\/\/[^\s<>"'`]+/gi) || []) {
    const v = parseVideoUrl(m.replace(/[),.!?;:\]}]+$/, ''));
    if (v) return v;
  }
  return null;
}

/** Title and channel from the provider's public oEmbed address. Returns null on any failure: the link still works. */
export async function fetchVideoMeta(v, fetchImpl = globalThis.fetch) {
  if (!v || (v.provider !== 'youtube' && v.provider !== 'vimeo') || typeof fetchImpl !== 'function') return null;
  const endpoint = v.provider === 'youtube' ? 'https://www.youtube.com/oembed?format=json&url=' : 'https://vimeo.com/api/oembed.json?url=';
  try {
    const r = await fetchImpl(endpoint + encodeURIComponent(canonicalUrl(v)), { credentials: 'omit', referrerPolicy: 'no-referrer', signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(7000) : undefined });
    if (!r.ok) return null;
    const d = await r.json();
    const title = typeof d.title === 'string' ? d.title.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
    const author = typeof d.author_name === 'string' ? d.author_name.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
    return title || author ? { title, author } : null;
  } catch { return null; }
}

/** Ask the Viora server for a transcript. The route is optional: any failure means "no transcript", never an error. */
export async function fetchTranscript(v, { api, token, fetchImpl = globalThis.fetch } = {}) {
  if (!v || !api || !token || typeof fetchImpl !== 'function') return null;
  try {
    const r = await fetchImpl(api + '/api/video', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ url: canonicalUrl(v) }), signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined });
    if (!r.ok) return null;
    const d = await r.json();
    const transcript = typeof d.transcript === 'string' ? d.transcript.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 60000) : '';
    return {
      transcript,
      title: typeof d.title === 'string' ? d.title.trim().slice(0, 200) : '',
      author: typeof d.author === 'string' ? d.author.trim().slice(0, 120) : '',
      duration: Number.isFinite(Number(d.duration)) && Number(d.duration) > 0 ? Number(d.duration) : 0,
    };
  } catch { return null; }
}

const clock = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };

/** The text Viora receives for a linked video. Says exactly what is and is not known. */
export function buildVideoText(v, meta = {}, extra = {}) {
  const title = extra.title || meta?.title || '', author = extra.author || meta?.author || '';
  const lines = ['Online video (' + (PROVIDER_NAMES[v.provider] || 'video') + '): ' + (title || canonicalUrl(v))];
  if (author) lines.push('Channel or author: ' + author);
  if (extra.duration) lines.push('Length: ' + clock(extra.duration));
  lines.push('Link: ' + canonicalUrl(v));
  if (extra.transcript) lines.push('', 'Transcript (what is said in the video; it has no description of what is shown on screen):', extra.transcript);
  else lines.push('', 'Viora could only read the title and link of this video. No transcript or frames were available, so Viora has NOT seen or heard it. Do not describe or summarize what happens in the video. Say plainly that you only have its title and link, and offer to help from the title or to work from a transcript or an uploaded copy of the video.');
  return lines.join('\n');
}

/** Download a direct video file in the browser, stopping at the size limit. Throws a sentence the person can act on. */
export async function fetchDirectVideo(url, { limit, fetchImpl = globalThis.fetch, signal, onProgress } = {}) {
  const u = parseUrlStrict(url);
  if (!u || u.protocol !== 'https:') throw new Error('Only https video links can be downloaded.');
  const tooBig = () => new Error('That video is larger than ' + Math.round(limit / 1e6) + ' MB. Use a shorter clip or upload a smaller file.');
  let r;
  try { r = await fetchImpl(u.href, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal }); }
  catch (e) { if (e?.name === 'AbortError') throw e; throw new Error('That site does not allow Viora to download the video. Download the file and upload it instead.'); }
  if (!r.ok) throw new Error('The video could not be downloaded (the site answered ' + r.status + ').');
  const type = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (type && !/^video\//.test(type) && type !== 'application/octet-stream' && type !== 'binary/octet-stream') throw new Error('That link is not a video file (the site sent ' + type + ').');
  const total = Number(r.headers.get('content-length')) || 0;
  if (limit && total > limit) throw tooBig();
  const chunks = []; let got = 0;
  if (r.body && r.body.getReader) {
    const reader = r.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.byteLength;
      if (limit && got > limit) { try { await reader.cancel(); } catch { /* already closed */ } throw tooBig(); }
      chunks.push(value);
      if (onProgress && total) onProgress(Math.min(1, got / total));
    }
  } else {
    const buf = new Uint8Array(await r.arrayBuffer());
    if (limit && buf.byteLength > limit) throw tooBig();
    chunks.push(buf); got = buf.byteLength;
  }
  if (!got) throw new Error('The video download was empty.');
  return new Blob(chunks, { type: /^video\//.test(type) ? type : '' });
}

/** A file name for a downloaded direct video: the last path segment, always ending in a supported extension. */
export function directFileName(url) {
  const u = parseUrlStrict(url);
  const last = u ? decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '') : '';
  const clean = last.replace(/[^\w .()-]+/g, '_').slice(0, 80);
  return DIRECT_EXT.test(clean) ? clean : 'video.mp4';
}

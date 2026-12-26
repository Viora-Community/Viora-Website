/* Video Captions: the pure parts (no DOM), so they can be tested. Audio here is mono Float32 samples at RATE. */
export const RATE = 16000;
const FRAME = 320; // 20 ms

/* Cut audio into caption-sized pieces, preferring the quietest moment so words are not split. Silent stretches are skipped.
   Returns [{ start, end }] in seconds. */
export function splitSpeech(samples, rate = RATE, { min = 2, max = 6, silence = 0.008 } = {}) {
  const levels = [];
  for (let i = 0; i < samples.length; i += FRAME) {
    let sum = 0; const stop = Math.min(samples.length, i + FRAME);
    for (let j = i; j < stop; j++) sum += samples[j] * samples[j];
    levels.push(Math.sqrt(sum / (stop - i)));
  }
  const sec = n => n * FRAME / rate, frames = s => Math.round(s * rate / FRAME), out = [];
  let from = 0;
  while (from < levels.length) {
    while (from < levels.length && levels[from] < silence) from++;
    if (from >= levels.length) break;
    let to = Math.min(levels.length, from + frames(max));
    if (to < levels.length) {
      let best = to, quiet = Infinity;
      for (let k = from + frames(min); k < to; k++) {
        const around = (levels[k - 1] + levels[k] + levels[k + 1]) / 3;
        if (around <= quiet) { quiet = around; best = k; }
      }
      to = best;
    }
    let end = to; while (end > from && levels[end - 1] < silence) end--;
    // keep a little air around the words
    out.push({ start: Math.max(out.length ? out[out.length - 1].end : 0, sec(from) - 0.1), end: Math.min(samples.length / rate, sec(end) + 0.15) });
    from = Math.max(to, from + 1);
  }
  return out;
}

export function encodeWav(samples, rate = RATE) {
  const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
  const str = (at, s) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
  return new Uint8Array(buf);
}

export function stamp(seconds, comma = false) {
  const ms = Math.max(0, Math.round(seconds * 1000)), p = (n, w = 2) => String(n).padStart(w, '0');
  return p(Math.floor(ms / 3600000)) + ':' + p(Math.floor(ms / 60000) % 60) + ':' + p(Math.floor(ms / 1000) % 60) + (comma ? ',' : '.') + p(ms % 1000, 3);
}
const clean = t => String(t || '').replace(/\s+/g, ' ').replace(/-->/g, '→').trim();
export const toSrt = cues => cues.filter(c => clean(c.text)).map((c, i) => `${i + 1}\n${stamp(c.start, true)} --> ${stamp(c.end, true)}\n${clean(c.text)}\n`).join('\n');
export const toVtt = cues => 'WEBVTT\n\n' + cues.filter(c => clean(c.text)).map(c => `${stamp(c.start)} --> ${stamp(c.end)}\n${clean(c.text).replace(/&/g, '&amp;').replace(/</g, '&lt;')}\n`).join('\n');

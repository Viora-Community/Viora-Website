/* Viora web app: knows what it is running on and how smoothly it can draw, and tunes itself to match.
   Everything is read on the device. Only a short "phone, iOS, Safari" line is sent with a chat message.
   The result is put on <html data-perf="lite|balanced|full">; Settings → General → Performance can override it. */

const MODE_KEY = 'viora_perf_mode', FPS_KEY = 'viora_fps';
export const MODES = ['auto', 'full', 'lite'];

export function describeDevice({ ua = '', touchPoints = 0, width = 0, height = 0 } = {}) {
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
  const os = ipad ? 'iPadOS' : /iPhone|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /CrOS/.test(ua) ? 'ChromeOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'unknown system';
  const type = ipad || (/Android/.test(ua) && !/Mobile/.test(ua)) ? 'tablet' : /iPhone|iPod|Android.*Mobile|Mobi/.test(ua) ? 'phone' : 'computer';
  const browser = /Edg(e|A|iOS)?\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'a browser';
  return { type, os, browser, width, height };
}

/* Unknown values (0) never count against a device: Safari and Firefox do not report memory. */
export function tierFor({ fps = 0, cores = 0, memory = 0, saveData = false } = {}) {
  if (saveData || (fps && fps < 40) || (memory && memory <= 2) || (cores && cores <= 2)) return 'lite';
  if (fps >= 55 && cores >= 8 && (!memory || memory >= 8)) return 'full';
  return 'balanced';
}

/* Median frame time, so one slow frame while the page settles does not decide the result. */
export function fpsFrom(stamps) {
  const gaps = stamps.slice(1).map((t, i) => t - stamps[i]).filter(g => g > 0).sort((a, b) => a - b);
  if (gaps.length < 10) return 0;
  return Math.round(1000 / gaps[Math.floor(gaps.length / 2)]);
}

export const deviceLine = d => d && d.os
  ? `DEVICE: The user is using Viora in ${d.browser} on a ${d.type} (${d.os}). When steps depend on the device, give the ones for this device unless they ask about another${d.type === 'phone' ? '; keep tables narrow for the small screen' : ''}.`
  : '';

const read = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* blocked storage: lasts until reload */ } };

let mode = null, fps = 0;
export const getMode = () => mode || (mode = MODES.includes(read(MODE_KEY, 'auto')) ? read(MODE_KEY, 'auto') : 'auto');

export function info() {
  const n = globalThis.navigator || {}, s = globalThis.screen || {};
  const d = describeDevice({ ua: n.userAgent, touchPoints: n.maxTouchPoints, width: s.width, height: s.height });
  return { ...d, fps: fps || Number(read(FPS_KEY, 0)) || 0, cores: n.hardwareConcurrency || 0, memory: n.deviceMemory || 0, saveData: !!n.connection?.saveData };
}
export const tier = () => getMode() === 'auto' ? tierFor(info()) : getMode();
export function apply() { const t = tier(); document.documentElement.setAttribute('data-perf', t); return t; }
export function setMode(m) { mode = MODES.includes(m) ? m : 'auto'; write(MODE_KEY, mode); return apply(); }

export function summary() {
  const i = info();
  return [`${i.type[0].toUpperCase() + i.type.slice(1)} · ${i.os} · ${i.browser}`, i.fps ? `${i.fps} FPS` : 'measuring FPS…',
    i.cores ? `${i.cores} cores` : '', i.memory ? `${i.memory >= 8 ? '8+' : i.memory} GB memory` : '', `running ${tier()}`].filter(Boolean).join(' · ');
}

/* Counts frames for about 1.5 s. A hidden tab draws no frames, so it waits until the page is visible. */
export function measureFps(done) {
  if (typeof requestAnimationFrame !== 'function') return;
  const start = () => {
    if (document.hidden) return document.addEventListener('visibilitychange', start, { once: true });
    const stamps = [];
    const tick = t => {
      if (document.hidden) return start();
      stamps.push(t);
      if (t - stamps[0] < 1500) return requestAnimationFrame(tick);
      const got = fpsFrom(stamps);
      if (got) { fps = got; write(FPS_KEY, String(got)); apply(); }
      done?.(got);
    };
    requestAnimationFrame(tick);
  };
  start();
}

/* Uses the last visit's result at once, then measures again after the loading screen has gone. */
export function init(done) {
  apply();
  const later = () => setTimeout(() => measureFps(done), 1200);
  if (document.readyState === 'complete') later(); else addEventListener('load', later, { once: true });
}

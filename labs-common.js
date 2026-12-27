/* Shared by the Daily briefing and Resume builder pages. */
import { ic } from './assets/x/ic.js';

const API = 'https://viora-auth-website.onrender.com';
export const $ = s => document.querySelector(s);
let session = null;
try { session = JSON.parse(localStorage.getItem('viora_session') || 'null'); } catch {}
export const signedIn = () => !!session?.token;
export const who = () => session || {};
/* Saved per account, so another person signing in on this browser does not see it. */
const key = name => `viora_${name}_${session?.email || ''}`;
export const load = name => { try { return JSON.parse(localStorage.getItem(key(name))); } catch { return null; } };
export const save = (name, value) => { try { localStorage.setItem(key(name), JSON.stringify(value)); } catch {} };

export async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(API + path, { method, cache: 'no-store', headers: { Authorization: 'Bearer ' + session.token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) })
    .catch(() => { throw new Error('Could not reach Viora. Check your connection and try again.'); });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = 'login.html'; throw new Error('Please sign in again.'); }
  if (!r.ok) throw new Error(data.error || 'Something went wrong. Please try again.');
  return data;
}
export function notice(message) { const n = $('#notice'); n.textContent = message || ''; n.hidden = !message; if (message) n.scrollIntoView({ block: 'nearest' }); }

export function start() {
  for (const el of document.querySelectorAll('[data-svg]')) el.innerHTML = ic(el.dataset.svg);
  $(signedIn() ? '#app' : '#gate').hidden = false;
  return signedIn();
}

/* Follow-up suggestions and the "Continue" decision for assistant replies.
   Everything here is a local, rule-based reading of the reply that was just shown: no extra model call, nothing is sent
   anywhere until the person taps a chip. Suggestions are plain messages Viora can answer without any special mode. */

const MAX = 3;
const has = (re, t) => re.test(t);

/** True when the answer looks like it stopped halfway: an open code block, or the last line ends mid-sentence. */
export function looksCutOff(text) {
  const t = String(text || '').trimEnd();
  if (t.length < 40) return false;
  if ((t.match(/```/g) || []).length % 2 === 1) return true;
  const last = t.split('\n').pop().trim();
  if (!last || /^(?:[-*•]|\d+[.)])\s*$/.test(last)) return false;
  if (/[.!?…:)\]}"'”’`*|>\p{Extended_Pictographic}]$/u.test(last)) return false; // a sentence, a list item, a table row, a closing mark or an emoji
  if (/^(?:[-*•]|\d+[.)])\s+\S{1,40}$/.test(last)) return false; // a short list item such as "- Paris"
  if (/^#{1,6}\s/.test(last)) return false;                       // a heading
  return /[\p{L}\p{N},;]$/u.test(last) && last.split(/\s+/).length >= 4;
}

/** Message the Continue button sends. */
export const CONTINUE_PROMPT = 'Continue exactly where your last answer stopped. Do not repeat what you already wrote.';

/** Up to three follow-up prompts that fit the reply. Returns [] where a follow-up would be noise. */
export function suggestFollowUps(reply, { assistant = 'flash', userText = '', hasSources = false } = {}) {
  const t = String(reply || '').trim();
  if (t.length < 80) return [];
  if (assistant === 'human' || assistant === 'humanize') return [];
  const out = [];
  const add = s => { if (s && !out.includes(s) && out.length < MAX) out.push(s); };
  const code = has(/```[\w+-]*\n[\s\S]{20,}?```/, t);
  const math = has(/\$\$[\s\S]+?\$\$|\\\(|\\frac|\\sqrt|(?:^|\n)\s*(?:solve|compute|calculate)\b/i, t) || (assistant === 'math' && !code);
  const steps = has(/(?:^|\n)\s*1[.)]\s+\S[\s\S]*\n\s*2[.)]\s+\S/, t);
  const table = has(/\n\|.+\|\n\|[\s:|-]+\|/, t);
  const long = t.length > 1400;
  const askedCompare = has(/\b(?:vs\.?|versus|compare|difference between)\b/i, userText);
  if (code) { add('Explain this code line by line'); add('Add error handling and edge cases'); add('Write tests for it'); }
  else if (math) { add('Check this answer another way'); add('Show a similar practice problem'); add('Explain the key step more simply'); }
  else if (hasSources) { add('Summarize the key points from the sources'); add('What is still uncertain or disputed?'); add('Find newer or more sources'); }
  else if (steps) { add('What could go wrong at each step?'); add('Turn this into a checklist'); add('Give a concrete example'); }
  else if (table || askedCompare) { add('Which one would you pick, and why?'); add('Summarize this in two sentences'); add('What am I missing?'); }
  else if (long) { add('Summarize this in 3 bullet points'); add('Give me a concrete example'); add('What are the main caveats?'); }
  else { add('Give me a concrete example'); add('Explain it more simply'); add('What should I do next?'); }
  return out.slice(0, MAX);
}

/* ---------- Viora-written follow-ups and new-chat starters (server: /api/followups and /api/starters) ---------- */

export const STARTER_TTL_MS = 5 * 60 * 60 * 1000; // the server rebuilds starters every five hours; the browser asks no more often than that
const STARTER_KEY = 'viora_starters_v1';
const clean = (list, max, maxLen = 90) => (Array.isArray(list) ? list : [])
  .filter(item => typeof item === 'string').map(item => item.replace(/\s+/g, ' ').trim())
  .filter((item, i, all) => item.length >= 8 && item.length <= maxLen && all.indexOf(item) === i).slice(0, max);

export const FOLLOWUP_TIMEOUT_MS = 30000; // the server writes them with a model that can be slow or briefly unavailable; 15 s gave up too soon
const FOLLOWUP_RETRY_PAUSE_MS = 1500;
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Questions about this conversation, written by Viora. Returns [] when it cannot get any, so a chat never breaks on them.
 * A try that times out, fails on the network, gets a 5xx or comes back empty (the model sometimes returns nothing usable) is
 * repeated once after a short pause. Anything the server refuses on purpose (sign-in, rate limit, bad request) is not repeated.
 * The reason a try failed is logged to the console so a missing row can be explained.
 */
export async function fetchFollowUps({ fetchImpl = fetch, api, token, messages, signal, retries = 1, wait = pause, warn = (...a) => console.warn(...a) }) {
  const convo = (Array.isArray(messages) ? messages : []).filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-6).map(m => ({ role: m.role, content: m.content.slice(0, 1500) }));
  if (convo.at(-1)?.role !== 'assistant') return [];
  const body = JSON.stringify({ messages: convo });
  let why = '';
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) return [];
    try {
      const response = await fetchImpl(api + '/api/followups', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body, signal: signal || AbortSignal.timeout(FOLLOWUP_TIMEOUT_MS)
      });
      if (response.ok) {
        const list = clean((await response.json())?.followups, MAX);
        if (list.length) return list;
        why = 'the server returned no usable questions';
      } else {
        why = 'the server answered ' + response.status;
        if (response.status >= 400 && response.status < 500 && response.status !== 408) break;
      }
    } catch (error) {
      if (signal?.aborted) return [];
      why = error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'the request timed out' : 'the request failed (' + (error?.message || 'network') + ')';
    }
    if (attempt < retries) await wait(FOLLOWUP_RETRY_PAUSE_MS);
  }
  try { warn('[viora] follow-up questions not shown: ' + why); } catch { /* logging is best effort */ }
  return [];
}

/**
 * Starter prompts for an empty chat: what people are talking about now plus "help me" prompts. The set is kept in the browser for
 * five hours, matching the server, and a stale or failed fetch falls back to the last saved set (or null, and the page shows its own).
 */
export async function loadStarters({ fetchImpl = fetch, api, token, storage = null, now = Date.now, force = false }) {
  const read = () => { try { return JSON.parse(storage?.getItem(STARTER_KEY) || 'null'); } catch { return null; } };
  const saved = read();
  const usable = saved && Array.isArray(saved.data?.prompts) && saved.data.prompts.length ? saved : null;
  if (!force && usable && now() - usable.savedAt < STARTER_TTL_MS && now() < (usable.data.refreshAt || 0)) return usable.data;
  try {
    const response = await fetchImpl(api + '/api/starters', { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const body = await response.json();
    const prompts = (Array.isArray(body?.prompts) ? body.prompts : [])
      .map(p => ({ text: typeof p?.text === 'string' ? p.text.replace(/\s+/g, ' ').trim() : '', kind: p?.kind === 'trending' ? 'trending' : 'help' }))
      .filter(p => p.text.length >= 8 && p.text.length <= 90).slice(0, 6);
    if (!prompts.length) throw new Error('no prompts');
    const data = { prompts, refreshAt: Number(body.refreshAt) || now() + STARTER_TTL_MS, source: body.source || 'live' };
    try { storage?.setItem(STARTER_KEY, JSON.stringify({ savedAt: now(), data })); } catch { /* storage full or blocked */ }
    return data;
  } catch { return usable ? usable.data : null; }
}

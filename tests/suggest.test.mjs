import test from 'node:test';
import assert from 'node:assert/strict';
import { looksCutOff, suggestFollowUps, CONTINUE_PROMPT, fetchFollowUps, loadStarters, STARTER_TTL_MS } from '../assets/x/suggest.js';

const long = s => s + ' ' + 'This sentence pads the reply so it is long enough to count as a real answer. '.repeat(3);

test('looksCutOff: open code fences and trailing half-sentences count; finished answers do not', () => {
  assert.equal(looksCutOff('Here is the function:\n```js\nfunction add(a, b) {\n  return a +'), true, 'unclosed code block');
  assert.equal(looksCutOff(long('Intro.') + '\nThe three main reasons for the change are cost, speed and the way that the'), true, 'ends mid-sentence');
  for (const done of [long('That covers it.'), long('Is that what you meant?'), long('Done!'), long('Here is the list:\n- Paris\n- Rome'), long('See the table:\n| a | b |\n|---|---|\n| 1 | 2 |'), long('## Summary'), long('It works 🎉'), long('Use `npm test`'), 'Short.']) assert.equal(looksCutOff(done), false, JSON.stringify(done.slice(-30)));
  assert.equal(looksCutOff(''), false); assert.equal(looksCutOff(null), false);
  assert.equal(looksCutOff('A closed block:\n```js\nconsole.log(1)\n```\n' + 'Padding text goes here to make it long. '.repeat(2)), false);
});

test('suggestFollowUps fits the reply, never exceeds three, has no duplicates and skips tiny or writing-studio replies', () => {
  const code = suggestFollowUps(long('Here:\n```py\nprint("hello world, this is code")\n```'));
  assert.deepEqual(code, ['Explain this code line by line', 'Add error handling and edge cases', 'Write tests for it']);
  assert.match(suggestFollowUps(long('We get $$x = 3$$ after dividing.'), { assistant: 'math' })[0], /another way/);
  assert.match(suggestFollowUps(long('Findings below.'), { hasSources: true })[0], /sources/i);
  assert.match(suggestFollowUps(long('Steps:\n1. Open it\n2. Close it\n3. Done'))[0], /go wrong/);
  assert.match(suggestFollowUps(long('| a | b |\n|---|---|\n| 1 | 2 |\n\nTable above.'), { userText: 'compare A vs B' })[0], /pick/i);
  assert.match(suggestFollowUps('x'.repeat(1600))[0], /3 bullet/);
  const plain = suggestFollowUps(long('A plain answer.'));
  assert.equal(plain.length, 3); assert.equal(new Set(plain).size, 3);
  assert.deepEqual(suggestFollowUps('Hi!'), []); assert.deepEqual(suggestFollowUps(''), []);
  assert.deepEqual(suggestFollowUps(long('Rewritten text.'), { assistant: 'humanize' }), []);
  assert.match(CONTINUE_PROMPT, /Continue/);
});

const jsonResponse = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const memory = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)) }; };
const convo = [{ role: 'user', content: 'Help me enter college' }, { role: 'assistant', content: long('Start with five schools.') }];

test('fetchFollowUps sends the conversation, returns Viora\'s questions, and never throws', async () => {
  let sent;
  const out = await fetchFollowUps({ api: 'https://api.test', token: 't', messages: convo, fetchImpl: async (url, init) => { sent = { url, init }; return jsonResponse({ followups: ['Which five schools should I shortlist?', 'Which five schools should I shortlist?', 'x', 'How do I ask for a fee waiver?', 'When are early deadlines due?', 'One more question here?'] }); } });
  assert.deepEqual(out, ['Which five schools should I shortlist?', 'How do I ask for a fee waiver?', 'When are early deadlines due?']);
  assert.equal(sent.url, 'https://api.test/api/followups');
  assert.equal(sent.init.headers.Authorization, 'Bearer t');
  assert.deepEqual(JSON.parse(sent.init.body).messages.map(m => m.role), ['user', 'assistant']);
  const quiet = { wait: async () => {}, warn: () => {} };
  assert.deepEqual(await fetchFollowUps({ api: 'a', token: 't', messages: convo, fetchImpl: async () => jsonResponse({}, 500), ...quiet }), []);
  assert.deepEqual(await fetchFollowUps({ api: 'a', token: 't', messages: convo, fetchImpl: async () => { throw new Error('offline'); }, ...quiet }), []);
  let called = false;
  assert.deepEqual(await fetchFollowUps({ api: 'a', token: 't', messages: [convo[1], convo[0]], fetchImpl: async () => { called = true; return jsonResponse({ followups: ['never shown here'] }); } }), []);
  assert.equal(called, false, 'no request unless the last message is Viora\'s reply');
});

test('fetchFollowUps tries again once after a slow, failed or empty answer, and says why when it gives up', async () => {
  const good = { followups: ['Which five schools should I shortlist?', 'How do I ask for a fee waiver?', 'When are early deadlines due?'] };
  const run = (script, extra = {}) => {
    const log = { calls: 0, waits: [], warns: [] };
    const fetchImpl = async () => { const step = script[Math.min(log.calls++, script.length - 1)]; if (step instanceof Error) throw step; return step; };
    return fetchFollowUps({ api: 'a', token: 't', messages: convo, fetchImpl, wait: async ms => { log.waits.push(ms); }, warn: m => log.warns.push(m), ...extra }).then(out => ({ out, ...log }));
  };
  const timeout = Object.assign(new Error('timed out'), { name: 'TimeoutError' });

  let r = await run([timeout, jsonResponse(good)]);
  assert.equal(r.out.length, 3); assert.equal(r.calls, 2); assert.deepEqual(r.waits, [1500]); assert.deepEqual(r.warns, [], 'no warning when the retry works');
  r = await run([jsonResponse({}, 503), jsonResponse(good)]);
  assert.equal(r.out.length, 3); assert.equal(r.calls, 2, 'a 5xx is retried');
  r = await run([jsonResponse({ followups: [] }), jsonResponse(good)]);
  assert.equal(r.out.length, 3); assert.equal(r.calls, 2, 'an empty answer is retried');

  r = await run([timeout]);
  assert.deepEqual(r.out, []); assert.equal(r.calls, 2, 'only one retry');
  assert.match(r.warns[0], /timed out/);
  r = await run([jsonResponse({ followups: [] })]);
  assert.match(r.warns[0], /no usable questions/);
  r = await run([new Error('offline')]);
  assert.match(r.warns[0], /request failed \(offline\)/);

  for (const status of [400, 401, 403, 429]) {
    r = await run([jsonResponse({}, status), jsonResponse(good)]);
    assert.deepEqual(r.out, [], status + ' is the server saying no'); assert.equal(r.calls, 1, status + ' is not retried');
    assert.match(r.warns[0], new RegExp('answered ' + status));
  }
  r = await run([jsonResponse({}, 408), jsonResponse(good)]);
  assert.equal(r.out.length, 3, '408 is a timeout and is retried');

  const controller = new AbortController(); controller.abort();
  r = await run([jsonResponse(good)], { signal: controller.signal });
  assert.deepEqual(r.out, []); assert.equal(r.calls, 0); assert.deepEqual(r.warns, [], 'a cancelled request makes no call and no noise');
});

test('loadStarters keeps a set for five hours, refetches after that, and falls back to the saved set when offline', async () => {
  let clock = 1_000_000, calls = 0, fail = false;
  const storage = memory();
  const body = n => ({ prompts: [{ text: 'Why is the launch everywhere today?', kind: 'trending' }, { text: 'Help me enter college', kind: 'help' }, { text: 'x', kind: 'help' }, { text: `Set number ${n} prompt`, kind: 'weird' }], refreshAt: clock + STARTER_TTL_MS, source: 'live' });
  const fetchImpl = async () => { calls++; if (fail) throw new Error('offline'); return jsonResponse(body(calls)); };
  const load = (extra = {}) => loadStarters({ api: 'https://api.test', token: 't', storage, now: () => clock, fetchImpl, ...extra });
  const first = await load();
  assert.deepEqual(first.prompts.map(p => p.kind), ['trending', 'help', 'help'], 'a too-short prompt is dropped and an unknown kind becomes help');
  assert.equal(calls, 1);
  clock += STARTER_TTL_MS - 1000;
  assert.deepEqual(await load(), first); assert.equal(calls, 1, 'no request inside five hours');
  clock += 2000; fail = true;
  assert.deepEqual(await load(), first, 'offline after five hours: the saved set is still shown');
  fail = false;
  const next = await load();
  assert.equal(calls, 3); assert.match(next.prompts[2].text, /Set number 3/);
  assert.equal(await loadStarters({ api: 'a', token: 't', storage: memory(), now: () => clock, fetchImpl: async () => { throw new Error('offline'); } }), null, 'nothing saved and offline: the page uses its own prompts');
  assert.equal(await loadStarters({ api: 'a', token: 't', storage: memory(), now: () => clock, fetchImpl: async () => jsonResponse({ prompts: [] }) }), null);
});

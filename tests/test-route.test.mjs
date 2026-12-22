import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// /test/app is the development copy of the app page. It must stay a thin copy: same behaviour, only the head and the
// look differ. A change that lands in one page and not the other is a bug that a test can catch.
const [app, tst] = await Promise.all([
  readFile(new URL('../app.html', import.meta.url), 'utf8'),
  readFile(new URL('../test/app/index.html', import.meta.url), 'utf8')
]);

const ALLOWED_EXTRA = [
  /^<base href="\/">$/,
  /^<title>Viora AI · New look \(test\)<\/title>$/,
  /^<meta name="robots" content="noindex">$/,
  /^<link rel="stylesheet" href="\/test\/new-look\.css">$/
];

test('/test/app is a noindex page with a root base and its own stylesheet', () => {
  assert.match(tst, /<meta name="robots" content="noindex">/);
  assert.match(tst, /<base href="\/">/);
  assert.match(tst, /<link rel="stylesheet" href="\/test\/new-look\.css">/);
  assert.match(tst, /<title>Viora AI · New look \(test\)<\/title>/);
  assert.doesNotMatch(tst, /location\.(replace|href)\s*=.*app\.html/, 'the test page never bounces visitors to production');
});

test('/test/app differs from app.html only in the allowed head lines', () => {
  const count = text => {
    const map = new Map();
    for (const line of text.split('\n')) map.set(line, (map.get(line) || 0) + 1);
    return map;
  };
  const a = count(app), b = count(tst);
  const only = (x, y) => [...x].filter(([line, n]) => (y.get(line) || 0) < n && line.trim());
  const extra = only(b, a).map(([line]) => line);
  const missing = only(a, b).map(([line]) => line);
  for (const line of extra) assert.ok(ALLOWED_EXTRA.some(re => re.test(line.trim())), 'unexpected line in /test: ' + line);
  // The page title is the one production line that /test replaces, which is why it shows up as "missing".
  const replaced = missing.filter(line => /^<title>/.test(line.trim()));
  assert.deepEqual(missing.filter(line => !replaced.includes(line)), [], 'app.html has lines that /test is missing');
  assert.equal(replaced.length, 1, 'only the title line is replaced');
  assert.equal(extra.length, 4, '/test adds exactly four lines');
  for (const line of [...extra, ...missing]) assert.doesNotMatch(line, /src="http/, 'no third-party script in the test page');
});

test('the chat behaviour of /test/app is the same code as production', () => {
  for (const marker of [
    /async function send\(text\)/,
    /responseLevel: (?:replyLevel|smartLevel)/g,
    /const SR_LEVELS = \{/,
    /id="sr-btn"/,
    /id="research-mode"/
  ]) {
    assert.match(app, marker);
    assert.match(tst, marker, 'the test page must carry ' + marker);
  }
  const script = html => html.slice(html.indexOf('<script type="module">'), html.indexOf('</script>', html.indexOf('<script type="module">')));
  assert.equal(script(tst), script(app), 'the inline chat module is identical in both pages');
});

test('/test/new-look.css points at the real stylesheet chain', async () => {
  const css = await readFile(new URL('../test/new-look.css', import.meta.url), 'utf8');
  assert.match(css, /assets\/x\/new-look\.css/);
  await readFile(new URL('../assets/x/new-look.css', import.meta.url), 'utf8');
});

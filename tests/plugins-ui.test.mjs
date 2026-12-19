import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = f => fs.readFileSync(new URL('../assets/plugins/' + f, import.meta.url), 'utf8');

test('plugin pages parse and never hand null or arrays straight to replaceChildren', () => {
  for (const file of ['plugins.js', 'admin-plugins.js', 'chat-cards.js', 'mentions.js']) new vm.Script(read(file), { filename: file });
  for (const file of ['plugins.js', 'admin-plugins.js']) {
    const direct = read(file).split('\n').filter(line => line.includes('.replaceChildren(') && !line.startsWith('const put ='));
    assert.deepEqual(direct, [], file);
  }
});

test('a plugin-level 401 does not sign the person out of Viora', () => {
  assert.match(read('plugins.js'), /res\.status === 401 && !\(data\?\.code \|\| data\?\.error\?\.code\)/);
});

test('an always-on plugin (Sherlock) shows "Always on" and no Connect or Disconnect button', () => {
  const src = read('plugins.js');
  const buttons = src.slice(src.indexOf('function actionButtons'), src.indexOf('function card('));
  assert.ok(buttons.indexOf('p.alwaysOn') > -1 && buttons.indexOf('p.alwaysOn') < buttons.indexOf("text: 'Disconnect'"), 'always-on is handled before the Disconnect button');
  assert.ok(buttons.indexOf('p.alwaysOn') < buttons.indexOf("text: 'Connect'"), 'and before the Connect button');
  assert.match(src, /p\.alwaysOn \? 'Always on' : 'Connected'/);
  assert.match(src, /\n  search: 'M/, 'the magnifier icon exists for the plugin card');
});

test('GitHub cards: a commit ends in a pull request button or an honest note, and a repo lookup shows matches', () => {
  const store = new Map();
  const ctx = { window: {}, document: { getElementById: () => ({}), createElement: () => ({ style: {}, append() {} }), head: { append() {} }, addEventListener() {}, currentScript: null }, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, fetch: async () => ({}), location: {}, console };
  ctx.window = ctx; vm.createContext(ctx);
  new vm.Script(read('chat-cards.js'), { filename: 'chat-cards.js' }).runInContext(ctx);
  const html = data => ctx.VioraPlugins.cardsHtml([{ plugin: 'github', pluginName: 'GitHub', action: 'commit_files', title: 'Commit code', status: 'ok', data }], 0, false);
  const withPr = html({ branch: 'fix/x', commit: 'abc1234', files_changed: 2, url: 'https://github.com/a/b/commit/abc', pull_request_url: 'https://github.com/a/b/pull/9' });
  assert.match(withPr, /href="https:\/\/github\.com\/a\/b\/pull\/9"[^>]*rel="noopener noreferrer"[^>]*>.*View pull request/s);
  assert.match(withPr, /fix\/x/);
  assert.match(html({ branch: 'fix/x', commit: 'abc1234', files_changed: 1, pull_request_error: 'GitHub rejected <b>it</b>' }), /commit was saved, but the pull request was not opened: GitHub rejected &lt;b&gt;it&lt;\/b&gt;/);
  assert.doesNotMatch(html({ branch: 'x', commit: 'y', files_changed: 1, pull_request_url: 'javascript:alert(1)' }), /javascript:/);
  const found = ctx.VioraPlugins.cardsHtml([{ plugin: 'github', pluginName: 'GitHub', action: 'find_repository', title: 'Find a repository', status: 'ok', data: { exact: true, total: 1, matches: [{ full_name: 'acme/site', private: false, url: 'https://github.com/acme/site' }] } }], 0, false);
  assert.match(found, /acme\/site/); assert.match(found, /plc-repos/);
});

test('live progress lines show between the cards as plain escaped text and never merge with a card', () => {
  const store = new Map();
  const ctx = { window: {}, document: { getElementById: () => ({}), createElement: () => ({ style: {}, append() {} }), head: { append() {} }, addEventListener() {}, currentScript: null }, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, fetch: async () => ({}), location: {}, console };
  ctx.window = ctx; vm.createContext(ctx);
  new vm.Script(read('chat-cards.js'), { filename: 'chat-cards.js' }).runInContext(ctx);
  const calls = [];
  ctx.VioraPlugins.add(calls, { status: 'note', text: 'Reading the <b>workflow</b> files.' });
  ctx.VioraPlugins.add(calls, { plugin: 'github', pluginName: 'GitHub', action: 'get_repository', title: 'View repository information', status: 'ok', data: { full_name: 'a/b' } });
  ctx.VioraPlugins.add(calls, { status: 'note', text: '' });
  assert.equal(calls.length, 2);
  const html = ctx.VioraPlugins.cardsHtml(calls, 0, false);
  assert.match(html, /<p class="plc-note">Reading the &lt;b&gt;workflow&lt;\/b&gt; files\.<\/p>/);
  assert.ok(html.indexOf('plc-note') < html.indexOf('View repository information'), 'the line comes before its card');
});

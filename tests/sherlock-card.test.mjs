import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const window = {};
vm.runInNewContext(fs.readFileSync(new URL('../assets/plugins/chat-cards.js', import.meta.url), 'utf8'),
  { window, localStorage: { getItem: () => null, setItem() {} }, document: { getElementById: () => true, addEventListener() {} } });
const P = window.VioraPlugins;
const base = { plugin: 'sherlock', pluginName: 'Sherlock', action: 'search_username', title: 'Search a username' };
const found = [{ site: 'GitHub', url: 'https://github.com/alice' }, { site: '<img>', url: 'javascript:alert(1)' }];

test('one search stays one card from start to result', () => {
  const calls = [];
  P.add(calls, { ...base, status: 'running', progress: { username: 'alice' } });
  assert.match(P.cardsHtml(calls, 0, true), /searching[\s\S]*wakes up/);
  P.add(calls, { ...base, status: 'running', progress: { search_id: 'abc', checked: 2, total: 5, found } });
  const html = P.cardsHtml(calls, 0, true);
  assert.match(html, /@alice/);
  assert.match(html, /2 of 5 sites checked · 2 found/);
  assert.ok(!html.includes('<img>') && !html.includes('href="javascript'));
  assert.match(P.cardsHtml(calls, 0, false), /stopped/);
  P.add(calls, { ...base, status: 'ok', data: { search_id: 'abc', username: 'alice', complete: false, checked: 3, total: 5, found } });
  P.add(calls, { ...base, action: 'get_search_results', status: 'running', progress: {} });
  P.add(calls, { ...base, action: 'get_search_results', status: 'ok', data: { search_id: 'abc', username: 'alice', complete: true, checked: 5, total: 5, found } });
  assert.equal(calls.length, 1);
  assert.match(P.cardsHtml(calls, 0, false), /✓ done/);
});

test('a failure keeps what was already found', () => {
  const calls = [];
  P.add(calls, { ...base, status: 'running', progress: { username: 'alice', checked: 1, total: 5, found } });
  P.add(calls, { ...base, status: 'error', error: { message: 'Service went away.' } });
  assert.match(P.cardsHtml(calls, 0, false), /GitHub[\s\S]*Service went away/);
});

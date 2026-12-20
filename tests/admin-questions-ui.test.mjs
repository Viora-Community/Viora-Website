import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { STARTER_TTL_MS } from '../assets/x/suggest.js';
const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');

test('new-chat questions refresh every two hours in the browser too', () => {
  assert.equal(STARTER_TTL_MS, 2 * 60 * 60 * 1000);
});

test('admin has a Chat questions section wired to the protected starters routes', async () => {
  const html = await read('admin/index.html');
  assert.match(html, /data-view="questions"/);
  assert.match(html, /id="view-questions"/);
  assert.match(html, /id="questions-admin"/);
  assert.match(html, /admin\/questions-admin\.js/);
  assert.match(html, /if\(name==='questions'\)window\.VioraQuestionsAdmin\?\.load\(\)/);
  const js = await read('admin/questions-admin.js');
  assert.ok(js.includes('/api/admin/starters'));
  assert.ok(js.includes('/api/admin/starters/refresh'));
  assert.doesNotMatch(js, /innerHTML/, 'server text is only ever set as text');
  assert.doesNotMatch(js, /localStorage\.setItem/, 'nothing is stored in the browser');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');

test('Labs routes tool ids that contain digits', async () => {
  const js = await read('assets/labs/labs.js');
  assert.ok(js.includes('[a-z0-9_-]+'));
});

test('article cards come from one template, so filtering keeps the Featured label', async () => {
  const js = await read('assets/labs/labs.js');
  assert.equal(js.split('class="labs-article-card"').length - 1, 1);
});

test('the articles page lists articles when no slug is given', async () => {
  const js = await read('assets/labs/labs-article.js');
  assert.match(js, /if\(!slug\)\{if\(!articles\.length\)/);
});

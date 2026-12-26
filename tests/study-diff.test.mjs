import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { diffWords, changesHtml } from '../assets/x/diff.js';
const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
const rebuilt = (parts, skip) => parts.filter(p => p.type !== skip).map(p => p.text).join('');

test('the changes view can rebuild both texts and marks only what differs', () => {
  const before = "We utilize synergies.\n\nIt's important to note the results.", after = "We use teamwork.\n\nIt's worth saying the results.";
  const parts = diffWords(before, after);
  assert.equal(rebuilt(parts, 'del'), after); assert.equal(rebuilt(parts, 'add'), before);
  assert.ok(parts.some(p => p.type === 'del' && p.text.includes('utilize synergies')));
  assert.deepEqual(diffWords('same text', 'same text'), [{ type: 'same', text: 'same text' }]);
});
test('changes are escaped, counted, and very long texts are refused', () => {
  const c = changesHtml('a <b>', 'a <i> now');
  assert.doesNotMatch(c.html, /<b>|<i>/); assert.ok(c.added >= 1);
  assert.equal(diffWords('x '.repeat(5000), 'y '.repeat(5000)), null);
});
test('every element id used by study.js exists, and pages link to Study', async () => {
  const [js, html] = [await read('study.js'), await read('study.html')];
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const used = [...js.matchAll(/'#([a-z][\w-]*)(?=['\s\[])/g)].map(m => m[1]).filter(id => id !== 'mode-');
  assert.deepEqual([...new Set(used)].filter(id => !ids.has(id)), []);
  for (const page of ['app.html', 'agents.html', 'research.html', 'notebooks.html', 'rewards.html']) assert.match(await read(page), /href="study\.html"/);
  for (const page of ['app.html', 'test/app/index.html']) assert.match(await read(page), /id="hz-diff"[\s\S]*syncChanges/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8');
const [js, html, css, app, icons] = await Promise.all(['agents.js', 'agents.html', 'agents.css', 'app.html', 'assets/x/ic.js'].map(read));

test('every element id used by agents.js exists in agents.html', () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const used = [...js.matchAll(/'#([a-z][\w-]*)(?=['\s\[])/g)].map(m => m[1]).filter(id => !['view-', 'new-agent'].includes(id));
  assert.deepEqual([...new Set(used)].filter(id => !ids.has(id)), []);
});
test('results are rendered through the safe Markdown renderer and there are no keys', () => {
  assert.doesNotMatch(js, /nvapi|api[_-]?key|sk-[a-z0-9]{8}/i);
  assert.match(js, /import \{ esc, safeUrl, render \} from '.\/md.js'/);
});
test('every icon an agent can use exists', async () => {
  const { ICON_NAMES } = await import('../assets/x/ic.js');
  const list = js.match(/const ICONS = \[([^\]]+)\]/)[1].split(',').map(x => x.trim().replace(/'/g, ''));
  assert.deepEqual(list.filter(n => !ICON_NAMES.includes(n)), []);
});
test('the chat and tool pages link to Agents, and the page fits a phone', async () => {
  assert.match(app, /href="agents\.html"/);
  for (const page of ['research.html', 'notebooks.html', 'rewards.html']) assert.match(await read(page), /href="agents\.html"/);
  assert.match(css, /@media\(max-width:800px\)/); assert.match(css, /overflow-x:hidden/);
});

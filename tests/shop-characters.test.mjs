import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
globalThis.window = globalThis;
await import('../assets/x/anime.js');
const A = globalThis.VioraAnime;

/* The same option lists the server sends (Viora-auth CHARACTER_OPTIONS). */
const OPTIONS = {
  hairStyle: [{ id: 'bob' }, { id: 'long' }, { id: 'twin' }, { id: 'spiky' }],
  hairColor: [{ id: 'ink', hex: '#232339' }, { id: 'sakura', hex: '#ff9ec7' }, { id: 'sky', hex: '#6fc3ff' }],
  eyeColor: [{ id: 'amber', hex: '#f5a524' }, { id: 'azure', hex: '#2f9bff' }],
  outfit: [{ id: 'academy', main: '#26346b', trim: '#f4f6ff' }, { id: 'street', main: '#2d2d44', trim: '#ff4fa3' }, { id: 'kimono', main: '#c2185b', trim: '#ffd166' }, { id: 'tech', main: '#16222f', trim: '#19e3ff' }, { id: 'mage', main: '#4527a0', trim: '#ffca28' }, { id: 'royal', main: '#f3efff', trim: '#7c5cff' }],
  accessory: ['none', 'ribbon', 'headphones', 'catears', 'halo', 'visor'].map(id => ({ id })),
  expression: ['smile', 'cool', 'wink', 'wow'].map(id => ({ id })),
  aura: ['none', 'sakura', 'stars', 'flame', 'frost'].map(id => ({ id }))
};

test('every option draws a well-formed SVG with unique ids', () => {
  for (const [key, list] of Object.entries(OPTIONS)) {
    for (const option of list) {
      const svg = A.render({ [key]: option.id }, OPTIONS, { label: 'Test' });
      assert.match(svg, /^<svg class="av" viewBox="0 0 200 250"[\s\S]*<\/svg>$/, key + ' ' + option.id);
      assert.equal((svg.match(/<svg/g) || []).length, 1);
      const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
      assert.equal(new Set(ids).size, ids.length, 'duplicate ids for ' + key + ' ' + option.id);
    }
  }
});

test('two characters on one page never share gradient ids', () => {
  const a = A.render({ aura: 'stars' }, OPTIONS), b = A.render({ aura: 'stars' }, OPTIONS);
  const idsOf = svg => new Set([...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
  for (const id of idsOf(a)) assert.equal(idsOf(b).has(id), false, id);
});

test('unknown ids fall back, and bad colours or labels never reach the markup', () => {
  const svg = A.render({ hairStyle: 'x"><script>', hairColor: 'nope', outfit: 'zzz', expression: 'evil', aura: '"><img src=x>' }, { ...OPTIONS, hairColor: [{ id: 'nope', hex: 'red"onload="x' }] }, { label: '"><script>alert(1)</script>' });
  assert.doesNotMatch(svg, /<script|onload=|<img|alert\(1\)<\/script>/);
  assert.match(svg, /^<svg/);
});

test('a character look is the design with the saved changes on top', () => {
  const item = { look: { hairColor: 'ink', aura: 'none' } };
  assert.deepEqual(A.lookOf(item, { aura: 'stars' }), { hairColor: 'ink', aura: 'stars' });
  assert.deepEqual(A.lookOf(item, null), item.look);
  assert.deepEqual(A.lookOf(null, null), {});
});

test('different looks give different pictures', () => {
  const base = { hairStyle: 'bob', hairColor: 'ink', eyeColor: 'amber', outfit: 'academy', accessory: 'none', expression: 'smile', aura: 'none' };
  const pics = new Set();
  for (const [key, list] of Object.entries(OPTIONS)) for (const option of list) pics.add(A.render({ ...base, [key]: option.id }, OPTIONS).replace(/av\d+/g, 'av'));
  assert.ok(pics.size >= 20, 'only ' + pics.size + ' distinct pictures');
});

test('the shop page has the Characters tab, the customizer and loads the renderer first', async () => {
  const page = await read('shop.html');
  assert.match(page, /data-tab="characters"/);
  assert.match(page, /id="cz-cust"/);
  assert.ok(page.indexOf('assets/x/anime.js') < page.indexOf('shop.js?'), 'anime.js must load before shop.js');
  assert.doesNotMatch(page, /mascot3d|data-vchar=/);
});

test('customizing sends option ids only, and a preview never charges anything', async () => {
  const js = await read('shop.js');
  assert.match(js, /\/api\/shop\/customize', 'POST', \{ itemId: item\.id, look \}/);
  assert.match(js, /if \(!owned\(item\)\) \{ \$\('#cz-cust'\)\.close\(\); openDialog\(item\); return; \}/, 'an unowned character goes through the normal confirm dialog');
  assert.doesNotMatch(js, /\b(price|points|balance)\s*:/, 'request bodies never carry an amount');
});

test('the old 3D mascot stays gone: the characters are flat SVG with no images or canvas', async () => {
  const src = await read('assets/x/anime.js');
  assert.doesNotMatch(src, /<img|<canvas|new Image|fetch\(|WebGL|three/i);
  await assert.rejects(() => readFile(new URL('../assets/x/mascot3d.js', import.meta.url)));
});

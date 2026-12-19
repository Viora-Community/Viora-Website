import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the sidebar More group opens the shop', async () => {
  const app = await read('app.html');
  assert.match(app, /id="nav-more-list"[\s\S]*?href="shop\.html"[^>]*>[\s\S]*?Shop/);
  assert.match(app, /assets\/shop-icon\.svg/);
});

test('no page loads the old 3D mascot, and only the shop shows the new SVG characters', async () => {
  for (const path of ['app.html', 'index.html', 'account.html', 'shop.html', 'test/app/index.html']) {
    assert.doesNotMatch(await read(path), /data-vchar=|character\.js|mascot3d/, path);
  }
  await assert.rejects(() => access(new URL('../assets/x/mascot3d.js', import.meta.url)));
});

test('the shop sells credits and looks, and sends item ids only', async () => {
  const page = await read('shop.html');
  for (const tab of ['credits', 'themes', 'wallpapers', 'bubbles', 'fonts']) assert.match(page, new RegExp(`data-tab="${tab}"`), tab);
  const js = await read('shop.js');
  assert.match(js, /\/api\/shop\/buy', 'POST', \{ itemId: item\.id, requestId: state\.requestId \}/);
  assert.match(js, /\/api\/shop\/equip/);
  assert.match(page, /id="cz-reset"/);
  assert.match(js, /kind, itemId: null/, 'reset switches every look off');
  assert.doesNotMatch(js, /\b(price|points|balance|credits)\s*:/, 'request bodies never carry an amount');
});

test('old shop links still arrive, and bought looks have styles', async () => {
  assert.match(await read('customize.html'), /url=shop\.html/);
  const css = await read('assets/x/themes.css');
  for (const id of ['wall-grid', 'wall-dots', 'wall-dusk', 'wall-nebula', 'bubble-outline', 'bubble-gradient', 'bubble-neon', 'font-serif', 'font-rounded', 'font-mono']) assert.match(css, new RegExp(id), id);
});

test('Community shows the same shop looks', async () => {
  const page = await read('community.html');
  assert.match(page, /assets\/x\/shop-apply\.js/);
  assert.match(await read('community.js'), /mine && !m\.ai \? 'own' : ''/);
  const css = await read('assets/x/themes.css');
  assert.match(css, /\.vc-view/);
  assert.match(css, /\.vc-msg\.own \.vc-msg-md/);
});

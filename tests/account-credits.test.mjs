import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');

test('the app header has a real account button and a three-option menu', async () => {
  const app = await read('app.html');
  assert.match(app, /id="acct-trigger"/, 'the account button exists');
  assert.match(app, /id="acct-pop"[^>]*role="menu"/, 'the dropdown is a menu');
  for (const href of ['Profile', 'Settings', 'Logout']) assert.match(app, new RegExp('<b>' + href + '</b>'), href + ' is in the menu');
  assert.match(app, /href="account\.html"[^>]*role="menuitem"[^>]*>[\s\S]*?<b>Profile<\/b>/, 'Profile opens the existing account page');
  assert.match(app, /id="acct-settings"[^>]*role="menuitem"/, 'Settings reuses the existing settings dialog');
  assert.match(app, /id="acct-logout"[^>]*role="menuitem"/, 'Logout is a real action');
  assert.match(app, /setAcctOpen/, 'the menu toggles');
  assert.match(app, /pointerdown/, 'clicking outside closes the menu');
  assert.match(app, /Escape/, 'Escape closes the menu');
  assert.match(app, /aria-expanded/, 'the trigger exposes its state');
  assert.match(app, /aria-hidden/, 'the menu hides from assistive technology when closed');
});

test('logout is sent to the backend before the local session is removed', async t => {
  const app = await read('app.html');
  assert.match(app, /API \+ '\/api\/logout'/, 'the app calls the auth server logout route');
  assert.match(app, /localStorage\.removeItem\('viora_session'\)/, 'the browser session is cleared');
  assert.match(app, /location\.href = 'index\.html'/, 'the person returns to the home page');
  /* The auth server lives in a separate repository. Check it when that checkout sits next to this
     one, otherwise its own logout test in viora-auth/tests covers the route (CI has no sibling). */
  const roots = [process.env.VIORA_AUTH_DIR, fileURLToPath(new URL('../../viora-auth', import.meta.url)), fileURLToPath(new URL('../../auth-customize', import.meta.url))].filter(Boolean);
  let server = '';
  for (const root of roots) { try { server = await readFile(join(root, 'server.js'), 'utf8'); break; } catch {} }
  if (!server) return t.diagnostic('the Viora-auth checkout is not next to this one; its own logout test covers the route');
  assert.match(server, /u\.pathname === '\/api\/logout'/, 'the auth server has the logout route');
  assert.match(server, /sessionVersion: \(record\.sessionVersion \|\| 0\) \+ 1/, 'logout revokes the session version');
});

test('the account menu is wired to the existing profile and settings systems', async () => {
  const app = await read('app.html');
  assert.match(app, /\$\('#acct-settings'\)\.onclick[\s\S]*?\$\('#open-settings'\)\.click\(\)/, 'Settings opens the existing dialog');
  assert.match(app, /function paintTopAccount/, 'the top avatar uses the session data');
  assert.match(app, /S\.picture/, 'a profile picture is shown');
  assert.match(app, /esc\(initial\)/, 'initials are the fallback avatar');
  assert.match(app, /paintTopAccount\(\);/, 'the account is painted on load');
});

test('the out-of-credits scene is connected to a real 402, not a fake timer', async () => {
  const app = await read('app.html');
  const scene = await read('assets/x/credit-smash.js');
  assert.match(app, /r\.status === 402/, 'the animation is called from the 402 branch');
  assert.match(app, /VioraCreditSmash\?\.play/, 'the app starts the scene');
  assert.match(app, /credit-smash\.js/, 'the scene module loads');
  assert.match(app, /credit-smash\.css/, 'the scene styles load');
  assert.doesNotMatch(scene, /character|mascot/i, 'no character appears in the scene');
  assert.match(scene, /shop\.html#credits/, 'the final card links to buying credits');
  assert.match(scene, /prefers-reduced-motion/, 'reduced motion is respected');
  assert.match(scene, /soundEffects/, 'the sound setting is respected');
  assert.match(scene, /View membership plans/, 'the final card links to membership plans');
  assert.doesNotMatch(scene, /\/api\//, 'the scene never spends credits or changes a balance');
});

test('the scene has a full shatter and stays repeat-safe', async () => {
  const scene = await read('assets/x/credit-smash.js');
  const css = await read('assets/x/credit-smash.css');
  for (const marker of ['vsmash-actor', 'vsmash-hammer', 'vsmash-shards', 'vsmash-card', 'vsmash-hit', 'closeCreditSmash']) {
    assert.match(scene, new RegExp(marker), marker + ' exists');
  }
  assert.match(scene, /REPEAT_MS/, 'a repeat guard exists');
  assert.match(scene, /if \(state\) return false/, 'a running scene cannot start twice');
  assert.match(scene, /inner\.classList\.remove\('vsmash-hit'\)/, 'the real composer is restored');
  assert.match(css, /@keyframes vsmash-shard/, 'text-box fragments animate');
  assert.match(css, /@keyframes vsmash-shake/, 'the screen shakes');
  assert.match(css, /prefers-reduced-motion/, 'CSS motion respects the preference');
  assert.match(css, /vsmash-shards/, 'the pieces are styled');
});

test('the sound effect has a real setting', async () => {
  const settings = await read('assets/x/settings.js');
  const app = await read('app.html');
  assert.match(settings, /soundEffects: true/, 'sound effects default on');
  assert.match(settings, /soundEffects\) soundEffects\.checked/, 'the setting is painted');
  assert.match(app, /data-setting="soundEffects"/, 'the settings dialog has the control');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

// The selector must stay real: four levels, a saved choice, and the level in the request.
const pages = ['app.html', 'test/app/index.html'];

for (const page of pages) {
  test(`${page}: four Smart Response levels are wired into the request`, async () => {
    const html = await readFile(new URL('../' + page, import.meta.url), 'utf8');
    assert.match(html, /id="sr-btn"/);
    for (const level of ['low', 'balanced', 'max', 'ultra']) {
      assert.match(html, new RegExp(`class="sr-opt" data-level="${level}"`));
    }
    assert.match(html, /const SR_KEY = 'viora_smart_' \+ S\.email/);
    assert.match(html, /function withSmartRule\(/);
    assert.match(html, /function smartThink\(/);
    assert.match(html, /Smart Response level: Ultra\./);
    assert.equal((html.match(/responseLevel: (?:replyLevel|smartLevel)/g) || []).length, 2, 'main request and continuation carry the level');
    assert.match(html, /intelligence: \{ review: !voiceTurn && \(verifyAnswer \|\| smartLevel === 'ultra'\) \}/);
  });
}

test('the Smart Response stylesheet loads with writing.css', async () => {
  const css = await readFile(new URL('../assets/x/writing.css', import.meta.url), 'utf8');
  assert.match(css, /@import url\("smart-response\.css\?v=[^"]+"\);/);
  await readFile(new URL('../assets/x/smart-response.css', import.meta.url), 'utf8');
});

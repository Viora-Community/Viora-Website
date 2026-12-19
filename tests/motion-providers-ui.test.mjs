/* Viora Motion page (image generation): it must send only what the image API accepts and must not keep video or upload leftovers. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../labs/motion/index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../assets/labs/motion.js', import.meta.url), 'utf8');
const labs = readFileSync(new URL('../assets/labs/labs.js', import.meta.url), 'utf8');

test('every element the script looks up exists in the page', () => {
  const ids = [...js.matchAll(/\['loading'[\s\S]*?\]\s*\.forEach/g)][0][0].match(/'[a-z-]+'/g).map(x => x.slice(1, -1));
  for (const id of ids) assert.ok(html.includes(`id="mo-${id}"`), 'missing #mo-' + id);
});

test('the page is text to image: no upload, no video player, no length or quality options', () => {
  for (const gone of ['mo-file', 'mo-drop', 'mo-video', 'name="seconds"', 'name="quality"']) assert.ok(!html.includes(gone), gone + ' should be gone');
  assert.ok(html.includes('id="mo-img-out"') && html.includes('id="mo-aspect"'));
  assert.ok(!/NVIDIA Cosmos3|image-to-video|Cosmos/i.test(html + js + labs), 'no video-model copy is left');
});

test('generate sends only prompt and aspect, and the aspects match what the server offers', () => {
  assert.match(js, /body: \{ prompt, aspect: el\.aspect\.value \}/);
  const values = [...html.matchAll(/<option value="([0-9_]+)"/g)].map(m => m[1]);
  assert.deepEqual(values, ['1_1', '16_9', '9_16', '4_3', '3_4']);
});

test('the result shows the picture with a JPG download, and Flash help sends no image thumbnail', () => {
  assert.match(js, /el\.download\.href = url/); assert.match(js, /\.jpg/);
  assert.ok(!/thumbnail/.test(js));
});

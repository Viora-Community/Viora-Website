/* Viora Motion page: the page must not claim a specific provider before the server says which one is working, and must show which one made the video. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../labs/motion/index.html', import.meta.url), 'utf8');
const js = readFileSync(new URL('../assets/labs/motion.js', import.meta.url), 'utf8');

test('the page does not hard-code NVIDIA as the one generating the video', () => {
  assert.ok(!/id="mo-gen-text">NVIDIA/.test(html), 'progress text starts neutral');
  assert.ok(!/NVIDIA SynthID watermark\.<\/p>\s*<\/div>/.test(html) && html.includes('id="mo-wm"'), 'the watermark note is filled in per provider');
  assert.match(js, /job\.provider, job\.fallback/, 'progress passes the provider the server reports');
});

test('the page copy does not say NVIDIA alone makes every video, since a backup service can take over', () => {
  const labs = readFileSync(new URL('../assets/labs/labs.js', import.meta.url), 'utf8');
  assert.ok(!/made by NVIDIA’s Cosmos3 Nano model/.test(html), 'hero text is provider-neutral');
  assert.ok(!/powered by NVIDIA Cosmos3 Nano/.test(html), 'meta description is provider-neutral');
  assert.ok(!/NVIDIA makes the video itself|NVIDIA doesn’t report a percentage/.test(html), 'progress and Flash notes are provider-neutral');
  assert.match(html, /backup video service/, 'the footer says a backup can make the video');
  assert.ok(!/video with NVIDIA’s Cosmos3 Nano model\./.test(labs), 'the Labs card does not claim NVIDIA alone');
});

test('the result shows which provider made the video, a fallback notice, and the NVIDIA watermark only for NVIDIA', () => {
  assert.ok(html.includes('id="mo-fb"') && html.includes('id="mo-wm"'));
  assert.match(js, /'Made with ' \+ made/);
  assert.match(js, /job\.fallback && made/);
  assert.match(js, /job\.provider\.id === 'nvidia' \? 'Videos made with NVIDIA/);
});

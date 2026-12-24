import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mentionAt, decorate, wrap, hideSpoilers } from '../assets/x/community-extras.js';

test('finds the @name being typed, not email addresses', () => {
  assert.deepEqual(mentionAt('hi @an', 6), { start: 3, query: 'an' });
  assert.deepEqual(mentionAt('@', 1), { start: 0, query: '' });
  assert.equal(mentionAt('mail a@b.com', 12), null);
});
test('spoilers and mentions are added outside code only', () => {
  const out = decorate('<p>@Ann Lee ||secret|| <code>||x|| @Ann Lee</code></p>', ['Ann', 'Ann Lee']);
  assert.match(out, /<span class="vc-at">@Ann Lee<\/span>/);
  assert.match(out, /class="vc-spoiler"[^>]*>secret</);
  assert.match(out, /<code>\|\|x\|\| @Ann Lee<\/code>/);
});
test('link addresses are never rewritten', () => {
  const html = '<a href="https://x.test/@Ann">link</a>';
  assert.equal(decorate(html, ['Ann']), html);
});
test('bold toggles on and off', () => {
  const on = wrap('a word', 2, 6, '**');
  assert.equal(on.text, 'a **word**');
  assert.equal(wrap(on.text, on.start, on.end, '**').text, 'a word');
});
test('names with apostrophes are highlighted and spoilers stay out of previews', () => {
  assert.match(decorate('<p>@Sam O&#39;Brien</p>', ["Sam O'Brien"]), /class="vc-at">@Sam O&#39;Brien</);
  assert.equal(hideSpoilers('he ||dies|| at the end'), 'he (spoiler) at the end');
});

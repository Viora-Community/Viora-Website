import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { cleanImages, normalizeEvent, galleryHtml, forSave } from '../assets/x/image-gallery.js';

const pic = (n, extra = {}) => ({ id: 'i' + n, title: 'Raspberry Pi 5 photo ' + n, thumb: `https://imgs.search.brave.com/x${n}/rs:fit:500:0:0/img${n}`, pageUrl: `https://shop${n}.example.com/pi5`, source: `shop${n}.example.com`, width: 500, height: 300 + n * 40, ...extra });

test('only https pictures from the two allowed hosts are accepted, and doubtful fields are cleaned', () => {
  const good = cleanImages([pic(1), pic(2, { thumb: 'https://upload.wikimedia.org/a/b.jpg', credit: 'Sam · CC BY 4.0' })]);
  assert.equal(good.length, 2); assert.equal(good[1].credit, 'Sam · CC BY 4.0');
  for (const bad of [{ thumb: 'http://imgs.search.brave.com/x' }, { thumb: 'https://evil.example/x.jpg' }, { thumb: 'https://imgs.search.brave.com.evil.example/x' }, { thumb: 'javascript:alert(1)' }, { thumb: 'data:image/svg+xml;base64,AAAA' },
    { thumb: 'https://user:pw@imgs.search.brave.com/x' }, { pageUrl: 'javascript:alert(1)' }, { pageUrl: '' }, { thumb: '' }]) assert.deepEqual(cleanImages([pic(1, bad)]), [], JSON.stringify(bad));
  assert.equal(cleanImages(Array.from({ length: 12 }, (_, n) => pic(n + 1))).length, 6, 'at most six');
  assert.deepEqual(cleanImages(null), []); assert.deepEqual(cleanImages('x'), []);
  const odd = cleanImages([pic(1, { width: 'huge', height: -3, title: '  <b>x</b>\n'.repeat(60) })])[0];
  assert.deepEqual([odd.width, odd.height], [0, 0]); assert.ok(odd.title.length <= 140);
});

test('events become message state, and a "ready" event without usable pictures is not shown as ready', () => {
  const ready = normalizeEvent({ state: 'ready', query: 'pi', providerLabel: 'Brave Search', images: [pic(1), pic(2)] });
  assert.equal(ready.state, 'ready'); assert.equal(ready.images.length, 2); assert.equal(ready.providerLabel, 'Brave Search');
  assert.equal(normalizeEvent({ state: 'ready', images: [pic(1, { thumb: 'https://evil.example/x' })] }).state, 'unavailable', 'never pretends a picture exists');
  assert.equal(normalizeEvent({ state: 'none', message: 'No pictures were found for this.', images: [pic(1)] }).images.length, 0);
  assert.equal(normalizeEvent({ state: 'explode' }), null); assert.equal(normalizeEvent(null), null); assert.equal(normalizeEvent('x'), null);
});

test('every state has honest markup: pictures, searching, none, unavailable and all-failed', () => {
  const g = normalizeEvent({ state: 'ready', query: 'Raspberry Pi 5', providerLabel: 'Brave Search', images: [pic(1), pic(2), pic(3)] });
  const html = galleryHtml(g, { index: 4 });
  assert.equal((html.match(/<figure /g) || []).length, 3);
  assert.match(html, /data-vi-open="4:i1"/); assert.match(html, /referrerpolicy="no-referrer"/); assert.match(html, /loading="lazy"/);
  assert.match(html, /aria-label="View larger: Raspberry Pi 5 photo 1"/); assert.match(html, /Images via Brave Search/); assert.match(html, /check how it may be used/);
  assert.match(html, /aspect-ratio:1\.\d+/, 'each picture keeps its own shape');
  assert.match(html, /shop1\.example\.com<\/span><\/figcaption>/, 'the source is shown');
  assert.equal(galleryHtml(g, { index: 0, failed: ['i1', 'i2'] }).match(/<figure /g).length, 1, 'a picture that failed to load is hidden');
  assert.match(galleryHtml(g, { index: 0, failed: ['i1', 'i2', 'i3'] }), /could not be loaded/);
  assert.match(galleryHtml({ state: 'searching', images: [] }, { live: true }), /Searching for pictures/);
  assert.equal(galleryHtml({ state: 'searching', images: [] }, { live: false }), '', 'a search that never finished is not shown as running forever');
  assert.match(galleryHtml(normalizeEvent({ state: 'none', message: 'No pictures were found for this.' })), /No pictures were found/);
  assert.match(galleryHtml(normalizeEvent({ state: 'unavailable', message: 'Image search is unavailable right now, so no pictures are shown.' })), /unavailable right now/);
  assert.equal(galleryHtml(null), '');
  assert.ok(!/<figure /.test(galleryHtml({ state: 'unavailable', images: [pic(1)] })), 'an unavailable search shows no pictures');
});

test('titles and sources from the web can never inject markup', () => {
  const g = normalizeEvent({ state: 'ready', query: '"><img src=x onerror=alert(1)>', providerLabel: '<b>x</b>', images: [pic(1, { title: '"><script>alert(1)</script>', source: '<img src=x onerror=alert(2)>', id: 'a"b' })] });
  const html = galleryHtml(g, { index: 0 });
  assert.equal(/<script|<img src=x/.test(html), false, 'injected tags stay escaped text: ' + html);
  assert.equal((html.match(/<img /g) || []).length, 1);
});

test('only finished galleries are saved with a chat', () => {
  const ready = normalizeEvent({ state: 'ready', images: [pic(1)] });
  assert.equal(forSave(ready).images.length, 1); assert.equal(forSave({ state: 'searching', images: [] }), undefined); assert.equal(forSave(null), undefined);
  assert.equal(forSave(normalizeEvent({ state: 'none' })).state, 'none');
});

test('no search-provider key or provider API address is anywhere in the website', () => {
  const walk = dir => readdirSync(dir).flatMap(name => { const p = dir + '/' + name; if (name === 'node_modules' || name === '.git' || name === 'tests') return []; return statSync(p).isDirectory() ? walk(p) : [p]; });
  const files = walk(new URL('..', import.meta.url).pathname.replace(/\/$/, '')).filter(f => /\.(html|js|mjs|css|json)$/.test(f));
  const hits = files.filter(f => /X-Subscription-Token|BRAVE_SEARCH_API_KEY|api\.search\.brave\.com|googleapis\.com\/customsearch|BSA[A-Za-z0-9_-]{20,}/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(hits, [], 'the browser only talks to Viora, never to an image-search provider');
});

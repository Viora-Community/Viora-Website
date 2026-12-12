import test from 'node:test';
import assert from 'node:assert/strict';
import { render } from '../md.js';

test('fenced code blocks render as escaped preformatted code', () => {
  const html = render('Before\n\n```js\nconst x = "<tag>";\n```\n\nAfter');
  assert.match(html, /<pre><code class="language-js">/);
  assert.match(html, /const x = &quot;&lt;tag&gt;&quot;;/);
  assert.match(html, /<p>Before<\/p>/);
  assert.match(html, /<p>After<\/p>/);
  assert.doesNotMatch(html, /<tag>/);
});

test('an unfinished code fence stays code to the end', () => {
  const html = render('```\n<a>\nnext line');
  assert.match(html, /<pre><code>/);
  assert.match(html, /&lt;a&gt;/);
  assert.doesNotMatch(html, /<a>/);
});

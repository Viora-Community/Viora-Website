import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { shareMessages, shareUrl } from '../assets/x/share.js';

test('only message text is shared, never attachments', () => {
  const out = shareMessages({ messages: [{ role: 'user', content: 'hi', att: [{ name: 'a.pdf' }] }, { role: 'assistant', content: '' }] });
  assert.deepEqual(out, [{ role: 'user', content: 'hi' }]);
  assert.equal(shareUrl('abc', 'https://x.test/app.html'), 'https://x.test/share.html?id=abc');
});

test('the chat page has the share button and wires it up', async () => {
  const app = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(app, /id="share-chat"/);
  assert.match(app, /\$\('#share-chat'\)\.onclick/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { runCommand, emojiOnly, linksIn, chatText } from '../assets/x/community-more.js';

test('slash commands turn into messages or open a form', () => {
  assert.equal(runCommand('/shrug oh well').text, 'oh well ¯\\_(ツ)_/¯');
  assert.equal(runCommand('/roll 20', () => 0.999).text, '🎲 Rolled **20** (1–20)');
  assert.equal(runCommand('/pick a, b', () => 0).text, '👉 I pick **a** (from a, b)');
  assert.deepEqual(runCommand('/poll'), { open: 'new-poll' });
  for (const other of ['hello', '/usr/bin/env', '/unknown', '/me', '/pick one', '/constructor']) assert.equal(runCommand(other), null, other);
});
test('only short emoji messages are big', () => {
  for (const yes of ['🎉', '❤️ 🔥', '👨‍👩‍👧', '🇺🇸']) assert.equal(emojiOnly(yes), true, yes);
  for (const no of ['hi 🎉', '123', '', '🎉'.repeat(7)]) assert.equal(emojiOnly(no), false, no);
});
test('links are listed newest first, and a chat can be saved as text', () => {
  const list = [{ id: '1', content: 'see https://a.test/x.', author: { name: 'Sam' }, createdAt: 0 }, { id: '2', content: 'https://b.test', createdAt: 0 }, { id: '3', deleted: true, content: 'https://c.test', createdAt: 0 }];
  assert.deepEqual(linksIn(list).map(l => l.url), ['https://b.test', 'https://a.test/x']);
  assert.match(chatText('#general', list), /^#general\n\n\[.*\] Sam: see https:\/\/a\.test\/x\.\n/);
  assert.doesNotMatch(chatText('#general', list), /c\.test/);
});

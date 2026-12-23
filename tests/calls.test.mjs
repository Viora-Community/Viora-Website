import test from 'node:test';
import assert from 'node:assert/strict';
import { createCalls } from '../assets/x/calls.js';

test('a chat knows how many people are in its call', () => {
  globalThis.addEventListener ||= () => {};
  let changes = 0;
  const calls = createCalls({ local: {}, ic: () => '', esc: String, toast: () => {}, initials: () => '', colorOf: () => '', openDM: () => {}, onChange: () => changes++ });
  calls.setMe('me');
  const peers = [{ peerId: 'p1', user: { id: 'sam', name: 'Sam' }, media: { audio: true } }];
  calls.handle('call', { room: 'r1', scopeType: 'dm', users: ['me', 'sam'], peers });
  calls.handle('call', { room: 'r2', scopeType: 'channel', channelId: 'ch1', users: [], peers });
  assert.equal(calls.count({ scopeType: 'dm', to: 'sam' }), 1);
  assert.equal(calls.count({ scopeType: 'channel', scopeId: 'ch1' }), 1);
  calls.handle('call', { room: 'r2', scopeType: 'channel', channelId: 'ch1', users: [], peers: [] });
  assert.equal(calls.count({ scopeType: 'channel', scopeId: 'ch1' }), 0);
  assert.equal(calls.count(null), 0);
  assert.equal(changes, 3);
});

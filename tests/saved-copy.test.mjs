import test from 'node:test';
import assert from 'node:assert/strict';

test('the saved copy is kept per account', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  await import('../assets/x/saved-copy.js');
  const saved = globalThis.VioraSaved;
  saved.save('credits', { remaining: 1 });
  assert.equal(saved.read('credits'), null, 'nothing is kept without a signed-in account');
  store.set('viora_session', JSON.stringify({ email: 'a@example.test' }));
  saved.save('credits', { remaining: 7 });
  assert.equal(saved.read('credits').data.remaining, 7);
  store.set('viora_session', JSON.stringify({ email: 'b@example.test' }));
  assert.equal(saved.read('credits'), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { frameSize, createCamera } from '../assets/x/camera.js';

test('snapshots are shrunk, never enlarged', () => {
  assert.deepEqual(frameSize(1920, 1080), { width: 1024, height: 576 });
  assert.deepEqual(frameSize(640, 480), { width: 640, height: 480 });
});
test('closing while the browser is still asking releases the camera', async () => {
  let give, stopped = 0;
  const win = { navigator: { mediaDevices: { getUserMedia: () => new Promise(r => { give = r; }) } } };
  const cam = createCamera({ dataset: {}, play: async () => {} }, win);
  const opening = cam.start(); cam.stop();
  give({ getTracks: () => [{ stop: () => stopped++ }] });
  assert.equal(await opening, false);
  assert.equal(stopped, 1); assert.equal(cam.on, false); assert.equal(cam.snapshot(), null);
});

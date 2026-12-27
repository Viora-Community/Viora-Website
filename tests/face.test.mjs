import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { facingCamera, turnedAway } from '../assets/x/face.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const face = nose => { const p = []; p[0] = { x: 0 }; p[30] = { x: nose }; p[16] = { x: 100 }; return p; };

test('head turn check tells a facing head from a turned one, either way', () => {
  assert.ok(facingCamera(face(52)) && !turnedAway(face(52)));
  for (const nose of [25, 75]) assert.ok(turnedAway(face(nose)) && !facingCamera(face(nose)));
});

test('pages wire up face sign-in with a self-hosted model', async () => {
  const [app, login, code] = await Promise.all(['../app.html', '../login.html', '../assets/x/face.js'].map(read));
  for (const id of ['face-card', 'face-form', 'face-list', 'face-password', 'face-password-row', 'face-consent', 'face-name', 'face-add', 'face-status']) assert.ok(app.includes(`id="${id}"`), id);
  assert.match(app, /initFaceSettings\(/);
  assert.match(login, /id="face-signin"/);
  assert.match(login, /initFaceLogin\(/);
  assert.doesNotMatch(code, /https?:\/\//, 'no third-party script or model host');
  for (const name of ['tiny_face_detector_model', 'face_landmark_68_model', 'face_recognition_model']) {
    for (const file of [`${name}.bin`, `${name}-weights_manifest.json`]) await access(new URL('../assets/vendor/face/' + file, import.meta.url));
  }
});

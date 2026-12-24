import test from 'node:test';
import assert from 'node:assert/strict';
import { describeDevice, tierFor, fpsFrom, deviceLine } from '../assets/x/device.js';
import { withPersona } from '../assets/x/persona.js';

test('recognises phones, tablets and computers', () => {
  const d = (ua, touchPoints = 0) => describeDevice({ ua, touchPoints });
  assert.equal(d('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1').type, 'phone');
  assert.equal(d('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15', 5).os, 'iPadOS');
  assert.equal(d('Mozilla/5.0 (Linux; Android 14; SM-X700) Chrome/130.0 Safari/537.36').type, 'tablet');
  assert.equal(d('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0 Safari/537.36 Edg/130.0').browser, 'Edge');
});
test('picks a tier, and missing values do not count against a device', () => {
  assert.equal(tierFor({ fps: 30, cores: 8 }), 'lite');
  assert.equal(tierFor({ fps: 60, cores: 2 }), 'lite');
  assert.equal(tierFor({ fps: 120, cores: 10 }), 'full');
  assert.equal(tierFor({ fps: 60, cores: 6 }), 'balanced');
  assert.equal(tierFor({}), 'balanced');
});
test('frame rate uses the middle frame time', () => {
  const stamps = Array.from({ length: 60 }, (_, i) => i * 1000 / 60 + (i > 30 ? 200 : 0));
  assert.equal(fpsFrom(stamps), 60);
  assert.equal(fpsFrom([0, 16]), 0);
});
test('the chat is told the device, and the assistant is Viora', () => {
  assert.match(deviceLine({ browser: 'Safari', type: 'phone', os: 'iOS' }), /Safari on a phone \(iOS\)/);
  assert.equal(deviceLine(null), '');
  for (const a of ['flash', 'search', 'math']) assert.match(withPersona(a, 'warm'), /Your name is Viora/);
});

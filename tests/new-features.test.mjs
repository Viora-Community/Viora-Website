import test from 'node:test';
import assert from 'node:assert/strict';
import { splitSpeech, encodeWav, toSrt, toVtt, RATE } from '../assets/labs/captions-core.js';
import { createPromptStore, matchPrompts } from '../assets/x/prompts.js';

const audio = parts => Float32Array.from(parts.flatMap(([seconds, loud]) => Array.from({ length: seconds * RATE }, (_, i) => loud ? 0.3 * Math.sin(i / 5) : 0)));

test('captions are cut at pauses, skip silence and stay short', () => {
  const pieces = splitSpeech(audio([[2, false], [4, true], [1, false], [4, true], [3, false]]));
  assert.equal(pieces.length, 2);
  assert.ok(Math.abs(pieces[0].start - 1.9) < 0.05 && pieces[0].end < 6.3);
  assert.ok(pieces[1].start >= 6.8 && pieces[1].end < 11.3);
  assert.ok(splitSpeech(audio([[20, true]])).every(p => p.end - p.start <= 6.3));
  assert.deepEqual(splitSpeech(audio([[3, false]])), []);
});

test('writes SRT, VTT and WAV', () => {
  const cues = [{ start: 1.5, end: 3, text: 'Hello  <there>' }, { start: 3, end: 4, text: ' ' }];
  assert.equal(toSrt(cues), '1\n00:00:01,500 --> 00:00:03,000\nHello <there>\n');
  assert.equal(toVtt(cues), 'WEBVTT\n\n00:00:01.500 --> 00:00:03.000\nHello &lt;there>\n');
  assert.equal(encodeWav(new Float32Array(RATE)).length, 44 + RATE * 2);
});

test('the prompt library saves, edits, searches and deletes per account', () => {
  const data = new Map(), storage = { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  const a = createPromptStore(storage, 'a@b.co');
  assert.equal(a.save({ text: '  ' }), false);
  a.save({ text: 'Summarize this\nin three points' });
  const [p] = a.list();
  assert.equal(p.title, 'Summarize this');
  a.save({ id: p.id, title: 'Recap', text: p.text });
  assert.deepEqual(a.list().map(x => x.title), ['Recap']);
  assert.equal(matchPrompts(a.list(), 'three').length, 1);
  assert.equal(createPromptStore(storage, 'c@d.co').list().length, 0);
  a.remove(p.id);
  assert.equal(a.list().length, 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { card, typeOf } from '../assets/x/upload-cards.js';

test('each kind of upload gets its own label', () => {
  assert.equal(typeOf('a.png', 'image').label, 'Image');
  assert.equal(typeOf('a.webm', 'video').label, 'Video');
  assert.equal(typeOf('a.mp3', 'audio').label, 'Audio');
  assert.equal(typeOf('a.pdf', 'file').label, 'PDF');
  assert.equal(typeOf('a.xlsx', 'file').label, 'Spreadsheet');
  assert.equal(typeOf('a.docx', 'file').label, 'Document');
  assert.equal(typeOf('noextension', 'file').label, 'File');
});

test('file names and notes are escaped on the card', () => {
  const html = card({ name: '<img src=x onerror=alert(1)>.txt', state: 'failed', note: '"<b>' });
  assert.doesNotMatch(html, /<img src=x|<b>"/);
  assert.match(html, /&lt;img src=x/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { DESIGN_PRESETS, COMMUNITY_BRANDS, rankChannelDesigns, resolveChannelDesign, designStyle, designReason } from '../assets/x/channel-design.js';

test('every built-in channel purpose resolves to its own layout', () => {
  const cases = [
    [{ name: 'general', type: 'text' }, 'general'],
    [{ name: 'announcements', type: 'announcement' }, 'announcements'],
    [{ name: 'bugs', type: 'text' }, 'bugs'],
    [{ name: 'feature-requests', type: 'text' }, 'requests'],
    [{ name: 'help', type: 'text' }, 'help'],
    [{ name: 'development', type: 'text' }, 'development'],
    [{ name: 'showcase', type: 'text' }, 'showcase'],
    [{ name: 'off-topic', type: 'text' }, 'off-topic']
  ];
  for (const [channel, expected] of cases) {
    const design = resolveChannelDesign(channel, { name: 'Viora AI Community' });
    assert.equal(design.preset, expected, channel.name);
    assert.ok(design.label && design.tagline && design.placeholder);
  }
});

test('custom channel names are understood from names and topics', () => {
  const cases = [
    ['Ideas', 'requests'],
    ['Bug Reports', 'bugs'],
    ['Show & Tell', 'showcase'],
    ['Q&A', 'help'],
    ['Dev Log', 'development'],
    ['Watercooler', 'off-topic'],
    ['Releases', 'announcements'],
    ['Support Desk', 'help'],
    ['Projects', 'showcase'],
    ['API notes', 'development'],
    ['Random corner', 'off-topic'],
    ['Team chat', 'general'],
    ['Feedback', 'requests']
  ];
  for (const [name, expected] of cases) assert.equal(resolveChannelDesign({ name }, { name: 'Makers Guild' }).preset, expected, name);
});

test('a community description adds context to a vague channel name', () => {
  const community = { name: 'Game Lab', description: 'We build games and share development updates.' };
  const design = resolveChannelDesign({ name: 'ideas', topic: 'What should we build next?' }, community);
  assert.equal(design.preset, 'requests');
  assert.equal(design.source, 'auto');
  assert.ok(design.ranked.includes('requests'));
});

test('announcement channels keep the official layout even with another name', () => {
  const design = resolveChannelDesign({ name: 'ideas', type: 'announcement' }, {});
  assert.equal(design.preset, 'announcements');
});

test('manual designs win, reset to automatic, and invalid presets fall back', () => {
  const channel = { name: 'bugs' };
  assert.equal(resolveChannelDesign(channel, {}, { mode: 'manual', preset: 'showcase' }).preset, 'showcase');
  assert.equal(resolveChannelDesign(channel, {}, { mode: 'manual', preset: 'showcase' }).source, 'manual');
  assert.equal(resolveChannelDesign(channel, {}, { mode: 'auto', preset: 'showcase' }).preset, 'bugs');
  assert.equal(resolveChannelDesign(channel, {}, { mode: 'manual', preset: 'not-real' }).preset, 'bugs');
  const ai = resolveChannelDesign(channel, {}, { mode: 'manual', preset: 'showcase', by: 'ai' });
  assert.equal(ai.source, 'ai');
  assert.match(designReason(ai, channel), /Viora AI/);
});

test('community brands are inherited by every channel', () => {
  for (const brand of Object.values(COMMUNITY_BRANDS)) {
    const design = resolveChannelDesign({ name: 'bugs' }, { brand: brand.id });
    assert.equal(design.brand.id, brand.id);
    assert.ok(brand.font && brand.font.length > 8, 'brand has a type stack');
    assert.match(designStyle(design), new RegExp('--ch-brand:' + brand.accent));
    assert.ok(designStyle(design).includes('--ch-font:' + brand.font));
  }
  assert.equal(resolveChannelDesign({ name: 'bugs' }, {}).brand.id, 'viora');
  assert.equal(resolveChannelDesign({ name: 'bugs' }, { brand: 'unknown' }).brand.id, 'viora');
});

test('the classifier reports why it picked a design and ranks alternatives', () => {
  const ranked = rankChannelDesigns({ name: 'bug-reports', topic: 'Crash reports' }, {});
  assert.equal(ranked[0].id, 'bugs');
  assert.ok(ranked.length >= 8);
  const design = resolveChannelDesign({ name: 'bug-reports', topic: 'Crash reports' }, {});
  assert.match(designReason(design, { name: 'bug-reports' }), /bug/i);
  assert.deepEqual(Object.keys(DESIGN_PRESETS).sort(), ['announcements', 'bugs', 'development', 'general', 'help', 'off-topic', 'requests', 'showcase']);
});

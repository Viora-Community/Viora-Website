import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVideoUrl, parseStart, canonicalUrl, embedUrl, findVideoLink, fetchVideoMeta, fetchTranscript, buildVideoText, fetchDirectVideo, directFileName } from '../assets/x/video-link.js';

test('YouTube links in every common shape are recognised', () => {
  const id = 'dQw4w9WgXcQ';
  for (const url of [
    `https://www.youtube.com/watch?v=${id}`, `https://youtube.com/watch?v=${id}&list=PL1`, `https://m.youtube.com/watch?v=${id}`,
    `https://youtu.be/${id}`, `https://www.youtube.com/shorts/${id}`, `https://www.youtube.com/embed/${id}`,
    `https://www.youtube.com/live/${id}`, `https://music.youtube.com/watch?v=${id}`, `https://www.youtube-nocookie.com/embed/${id}`,
  ]) {
    const v = parseVideoUrl(url);
    assert.equal(v?.provider, 'youtube', url);
    assert.equal(v.id, id, url);
    assert.equal(canonicalUrl(v), `https://www.youtube.com/watch?v=${id}`);
  }
  assert.equal(parseVideoUrl('https://youtu.be/dQw4w9WgXcQ?t=1m30s').start, 90);
  assert.equal(parseVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=45').start, 45);
});

test('links that only look like YouTube are rejected', () => {
  for (const url of [
    'https://www.youtube.com/', 'https://www.youtube.com/watch?v=short', 'https://www.youtube.com/@channel',
    'https://notyoutube.com/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
    'https://evil.example/?u=youtube.com/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'ftp://youtu.be/dQw4w9WgXcQ',
    'https://user:pw@www.youtube.com/watch?v=dQw4w9WgXcQ', '', null, undefined, 'not a url',
  ]) assert.equal(parseVideoUrl(url), null, String(url));
});

test('Vimeo links, including unlisted ones with a hash, are recognised', () => {
  assert.deepEqual(
    (({ provider, id, hash }) => ({ provider, id, hash }))(parseVideoUrl('https://vimeo.com/76979871')),
    { provider: 'vimeo', id: '76979871', hash: undefined });
  const unlisted = parseVideoUrl('https://vimeo.com/76979871/a1b2c3d4e5');
  assert.equal(unlisted.hash, 'a1b2c3d4e5');
  assert.equal(canonicalUrl(unlisted), 'https://vimeo.com/76979871/a1b2c3d4e5');
  assert.equal(parseVideoUrl('https://player.vimeo.com/video/76979871?h=a1b2c3d4e5').hash, 'a1b2c3d4e5');
  assert.equal(parseVideoUrl('https://vimeo.com/channels/staffpicks/76979871').id, '76979871');
  assert.equal(parseVideoUrl('https://vimeo.com/staffpicks'), null);
});

test('direct video files must be https and mp4, m4v or webm', () => {
  assert.equal(parseVideoUrl('https://cdn.example.com/clips/demo.mp4?sig=1').provider, 'direct');
  assert.equal(parseVideoUrl('https://cdn.example.com/demo.WEBM').provider, 'direct');
  assert.equal(parseVideoUrl('http://cdn.example.com/demo.mp4'), null);
  assert.equal(parseVideoUrl('https://cdn.example.com/demo.exe'), null);
  assert.equal(parseVideoUrl('https://cdn.example.com/article.html'), null);
});

test('embed addresses are built only from validated parts', () => {
  assert.equal(embedUrl(parseVideoUrl('https://youtu.be/dQw4w9WgXcQ?t=30')), 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&start=30');
  assert.equal(embedUrl(parseVideoUrl('https://vimeo.com/76979871/a1b2c3d4e5')), 'https://player.vimeo.com/video/76979871?dnt=1&h=a1b2c3d4e5');
  assert.equal(embedUrl(parseVideoUrl('https://cdn.example.com/demo.mp4')), null);
  assert.equal(embedUrl({ provider: 'youtube', id: '"><script>alert(1)</script>' }), null);
  assert.equal(embedUrl({ provider: 'vimeo', id: '1234567', hash: '"><x' }), 'https://player.vimeo.com/video/1234567?dnt=1');
  assert.equal(embedUrl(null), null);
});

test('start times accept seconds and h/m/s forms only', () => {
  assert.equal(parseStart('90'), 90);
  assert.equal(parseStart('1h2m3s'), 3723);
  assert.equal(parseStart('2m'), 120);
  assert.equal(parseStart('abc'), 0);
  assert.equal(parseStart(''), 0);
  assert.equal(parseStart('-5'), 0);
});

test('findVideoLink picks the first video link out of a sentence and ignores other links', () => {
  const v = findVideoLink('Check https://example.com/post then summarize this (https://youtu.be/dQw4w9WgXcQ), thanks!');
  assert.equal(v.id, 'dQw4w9WgXcQ');
  assert.equal(findVideoLink('Only https://example.com/post here'), null);
  assert.equal(findVideoLink(''), null);
});

const json = (body, ok = true, status = 200) => ({ ok, status, json: async () => body });

test('oEmbed metadata is cleaned and a failure never throws', async () => {
  const v = parseVideoUrl('https://youtu.be/dQw4w9WgXcQ');
  let asked;
  const meta = await fetchVideoMeta(v, async (url) => { asked = url; return json({ title: '  A   title\n', author_name: 'Someone' }); });
  assert.deepEqual(meta, { title: 'A title', author: 'Someone' });
  assert.match(asked, /^https:\/\/www\.youtube\.com\/oembed\?format=json&url=https%3A%2F%2Fwww\.youtube\.com%2Fwatch%3Fv%3DdQw4w9WgXcQ$/);
  assert.equal(await fetchVideoMeta(v, async () => json({}, false, 404)), null);
  assert.equal(await fetchVideoMeta(v, async () => { throw new TypeError('network'); }), null);
  assert.equal(await fetchVideoMeta(parseVideoUrl('https://cdn.example.com/a.mp4'), async () => json({ title: 'x' })), null);
});

test('transcripts come from the optional server route and a missing route means no transcript', async () => {
  const v = parseVideoUrl('https://youtu.be/dQw4w9WgXcQ');
  let call;
  const got = await fetchTranscript(v, { api: 'https://api.example', token: 't0k', fetchImpl: async (url, init) => { call = { url, init }; return json({ transcript: 'Hello   there\n\n\n\nworld', title: 'T', author: 'A', duration: 61 }); } });
  assert.equal(call.url, 'https://api.example/api/video');
  assert.equal(call.init.headers.Authorization, 'Bearer t0k');
  assert.equal(JSON.parse(call.init.body).url, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.deepEqual(got, { transcript: 'Hello there\n\nworld', title: 'T', author: 'A', duration: 61 });
  assert.equal(await fetchTranscript(v, { api: 'https://api.example', token: 't', fetchImpl: async () => json({}, false, 404) }), null);
  assert.equal(await fetchTranscript(v, { api: 'https://api.example', token: '', fetchImpl: async () => json({}) }), null);
});

test('Viora is told exactly what it has: a transcript, or only a title', () => {
  const v = parseVideoUrl('https://youtu.be/dQw4w9WgXcQ');
  const withTranscript = buildVideoText(v, { title: 'Demo', author: 'Ann' }, { transcript: 'first words', duration: 3725 });
  assert.match(withTranscript, /Online video \(YouTube\): Demo/);
  assert.match(withTranscript, /Channel or author: Ann/);
  assert.match(withTranscript, /Length: 1:02:05/);
  assert.match(withTranscript, /first words/);
  assert.doesNotMatch(withTranscript, /has NOT seen or heard/);

  const titleOnly = buildVideoText(v, { title: 'Demo', author: '' });
  assert.match(titleOnly, /has NOT seen or heard it/);
  assert.match(titleOnly, /Do not describe or summarize what happens/);
  assert.match(buildVideoText(v), /watch\?v=dQw4w9WgXcQ/);
});

function bodyOf(chunks) {
  let i = 0;
  return { getReader: () => ({ read: async () => i < chunks.length ? { done: false, value: chunks[i++] } : { done: true }, cancel: async () => { i = chunks.length; } }) };
}
const response = (chunks, headers = {}, ok = true, status = 200) => ({ ok, status, headers: { get: k => headers[k.toLowerCase()] ?? null }, body: bodyOf(chunks) });

test('a direct video downloads with progress and returns a typed blob', async () => {
  const seen = [];
  const blob = await fetchDirectVideo('https://cdn.example.com/a.mp4', {
    limit: 100, onProgress: p => seen.push(p),
    fetchImpl: async () => response([new Uint8Array(30), new Uint8Array(30)], { 'content-type': 'video/mp4', 'content-length': '60' }),
  });
  assert.equal(blob.size, 60);
  assert.equal(blob.type, 'video/mp4');
  assert.deepEqual(seen, [.5, 1]);
});

test('direct downloads refuse oversize files, non-video content, http links and blocked hosts', async () => {
  const big = (h) => async () => response([new Uint8Array(80), new Uint8Array(80)], h);
  await assert.rejects(fetchDirectVideo('https://cdn.example.com/a.mp4', { limit: 100, fetchImpl: big({ 'content-type': 'video/mp4', 'content-length': '160' }) }), /larger than/);
  await assert.rejects(fetchDirectVideo('https://cdn.example.com/a.mp4', { limit: 100, fetchImpl: big({ 'content-type': 'video/mp4' }) }), /larger than/);
  await assert.rejects(fetchDirectVideo('https://cdn.example.com/a.mp4', { limit: 1e6, fetchImpl: async () => response([new Uint8Array(5)], { 'content-type': 'text/html' }) }), /not a video file/);
  await assert.rejects(fetchDirectVideo('http://cdn.example.com/a.mp4', { limit: 1e6, fetchImpl: async () => response([]) }), /https/);
  await assert.rejects(fetchDirectVideo('https://cdn.example.com/a.mp4', { limit: 1e6, fetchImpl: async () => { throw new TypeError('Failed to fetch'); } }), /does not allow Viora to download/);
  await assert.rejects(fetchDirectVideo('https://cdn.example.com/a.mp4', { limit: 1e6, fetchImpl: async () => response([], {}, false, 403) }), /answered 403/);
  await assert.rejects(fetchDirectVideo('https://cdn.example.com/a.mp4', { limit: 1e6, fetchImpl: async () => response([], { 'content-type': 'video/mp4' }) }), /empty/);
});

test('downloaded videos get a safe name with a supported extension', () => {
  assert.equal(directFileName('https://cdn.example.com/clips/My%20Demo.mp4?x=1'), 'My Demo.mp4');
  assert.equal(directFileName('https://cdn.example.com/clip.webm'), 'clip.webm');
  assert.equal(directFileName('https://cdn.example.com/'), 'video.mp4');
  assert.equal(directFileName('https://cdn.example.com/a<b>.mp4'), 'a_b_.mp4');
});

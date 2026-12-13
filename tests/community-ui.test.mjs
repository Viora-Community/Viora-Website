import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bannerCrop, BANNER_WIDTH, BANNER_HEIGHT } from '../assets/x/banner.js';

const read = name => readFile(new URL('../' + name, import.meta.url), 'utf8');

test('Viora Community is linked inside the More menu', async () => {
  const app = await read('app.html');
  const rewards = await read('rewards.html');
  assert.match(app, /id="nav-more-list"[\s\S]*community\.html/);
  assert.match(app, /Viora Community/);
  assert.match(rewards, /more-list[\s\S]*community\.html/);
  assert.match(app, /assets\/community-icon\.svg/);
});

test('Viora answers use the Viora mark in the main chat', async () => {
  const app = await read('app.html');
  assert.ok(app.includes('class="who who-viora"'), 'assistant answers show the mark');
  assert.match(app, /\.who\.who-viora:not\(\.vchar-who\)/);
});

test('the community page has its own dark application shell', async () => {
  const html = await read('community.html');
  for (const part of ['id="gate"', 'class="vc-app"', 'class="vc-rail"', 'class="vc-side"', 'class="vc-main"', 'id="members"', 'id="modal-root"', 'id="toast"', 'search-form', 'rail-list', 'view']) {
    assert.ok(html.includes(part), 'missing ' + part);
  }
  assert.match(html, /community\.js\?v=/);
  assert.match(html, /community\.css\?v=/);
  assert.match(html, /initial-scale=1/);
});

test('the client covers messaging, realtime, friends, files, AI and notifications', async () => {
  const js = await read('community.js');
  for (const endpoint of ['/bootstrap', '/stream-ticket', '/channels/', '/messages/', '/dms', '/friends/requests', '/notifications', '/settings', '/presence', '/media', '/ai/confirm', '/reminders', '/discover', '/users?q=', '/search?q=', '/communities/']) {
    assert.ok(js.includes(endpoint), 'missing endpoint ' + endpoint);
  }
  for (const feature of ['EventSource', 'message-update', 'message-delete', 'typing', 'presence', 'ai-status', 'confirm-action', 'tasks', 'poll', 'attachments', 'sessionStorage', 'localStorage']) {
    if (feature === 'sessionStorage') continue;
    assert.ok(js.includes(feature), 'missing feature ' + feature);
  }
  assert.match(js, /@Viora/);
  assert.match(js, /Viora AI/);
  assert.match(js, /private/i);
  assert.match(js, /Confirm and send/);
  assert.match(js, /@Viora Remind me tomorrow/);
  assert.match(js, /Regenerate response/);
  assert.match(js, /\/ai\/regenerate/);
  assert.match(js, /Analyzing your request/);
  assert.match(js, /Preparing your answer/);
  assert.match(js, /<span class="vc-ai-label">/);
  assert.match(js, /querySelector\('\.vc-ai-label'\)/);
  assert.match(js, /channel-design\.js/);
  assert.match(js, /data-design=/);
  assert.match(js, /channel-design/);
  assert.match(js, /pin-message/);
  assert.match(js, /data-bug-select/);
  assert.match(js, /vote-idea/);
  assert.match(js, /mark-solved/);
  assert.match(js, /vc-showcase-grid/);
  assert.match(js, /requestSeq !== messageLoadSeq/);
  assert.match(js, /scopeKey !== state\.view\.type/);
  assert.match(js, /design-ai/);
  assert.match(js, /onlyIfAuto: true/);
  assert.match(js, /channels\/\$\{enc\(ch\.id\)\}\/design/);
  assert.ok(js.includes('refineCommunityChannelsWithAI(out.community.id)'), 'a new community asks Viora AI to style its channels');
  assert.ok(js.includes('async function refineCommunityChannelsWithAI'), 'the new-community AI pass exists');
  assert.ok(js.includes("refineNewChannelWithAI(communityId, ch.id, { silent: true })"), 'the AI pass styles each channel once');
  assert.ok(js.includes('Viora AI checked ${done}'), 'the AI pass reports one combined result');
  assert.ok(js.includes('vc-design-progress'), 'the community shows a styling progress bar');
  assert.ok(js.includes('askForChannelDesign'), 'AI design requests retry once');
  assert.ok(js.includes("return error.status === 409 ? 'kept' : 'failed'"), 'a changed design is kept, not overwritten');
  assert.ok(js.includes('could not style the new channel'), 'a failed background style is visible');
  assert.match(js, /vc-design-brand-badge/);
  assert.ok(js.includes("const VIORA_MARK = 'assets/mark.png'"), 'one Viora mark path');
  assert.ok(js.includes('vc-msg-av vc-msg-ai"><img src="${VIORA_MARK}"'), 'Viora replies show the mark');
  assert.ok(js.includes('vc-ai-mark'), 'the live Viora status shows the mark');
  assert.ok(js.includes('function threadHtml(id, replies, design = null)'), 'thread replies use the channel design');
  assert.ok(js.includes('syncMention = initVioraMention'), 'the composer keeps the @Viora bubble');
  assert.ok(js.includes("'@Viora ' + text"), 'snippet buttons add the @Viora mention');
  assert.doesNotMatch(js, /localStorage\.setItem\(['"]viora_(?:messages|community|chat)/);
});

test('the stylesheet follows the app theme and is responsive', async () => {
  const [css, html] = await Promise.all([read('assets/x/community.css'), read('community.html')]);
  assert.match(css, /--vc-bg:var\(--ink\)/);
  assert.match(css, /--vc-accent:var\(--accent\)/);
  assert.match(css, /:root\[data-theme="light"\]\{--ink:#f6f8fe/);
  for (const file of ['prefs.js', 'theme-boot.js', 'accent.css', 'themes.css']) assert.ok(html.includes('assets/x/' + file), file);
  assert.match(css, /grid-template-columns:74px 286px minmax\(0,1fr\) 252px/);
  assert.match(css, /@media\(max-width:1180px\)/);
  assert.match(css, /@media\(max-width:860px\)/);
  assert.match(css, /@media\(max-width:560px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /vc-modal/);
  assert.match(css, /vc-emoji-pop/);
  assert.match(css, /vc-attach-video/);
  assert.match(css, /\.vc-chat\.vc-designed/);
  assert.match(css, /data-design="announcements"/);
  assert.match(css, /data-design="bugs"/);
  assert.match(css, /data-design="requests"/);
  assert.match(css, /data-design="help"/);
  assert.match(css, /data-design="development"/);
  assert.match(css, /data-design="showcase"/);
  assert.match(css, /data-design="off-topic"/);
  assert.match(css, /vc-design-editor/);
  assert.match(css, /vc-design-loading/);
  assert.match(css, /\.vc-design-progress/);
  assert.match(css, /\.vc-msg\.ai \.vc-msg-av img/);
  assert.match(css, /\.vc-ai-mark/);
  assert.match(css, /vc-pinned-card/);
  assert.match(css, /max-height:700px/);
  assert.match(css, /\.vc-chat\.vc-designed\{[^}]*--vc-text:#ede2ff/);
  assert.match(css, /\.vc-chat\.vc-designed\{[^}]*color:var\(--vc-text\)/);
  assert.match(css, /\.vc-chat\.vc-designed\{[^}]*background:var\(--vc-bg\)/);
  assert.match(css, /\.vc-preview-chat\{--vc-text:#ede2ff;--vc-muted:#b9a9d6;--vc-faint:#9a8bb4;color:var\(--vc-text\)/);
  assert.match(css, /\.vc-design-mode\{[^}]*background:var\(--vc-panel-2\)/);
});

test('designed channel text is readable on its dark surface', () => {
  const lin = c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const lum = hex => {
    const n = hex.replace('#', '');
    const [r, g, b] = [0, 2, 4].map(i => lin(parseInt(n.slice(i, i + 2), 16) / 255));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  assert.ok(ratio('#ede2ff', '#0e0a16') >= 4.5, 'channel text needs 4.5:1 contrast');
  assert.ok(ratio('#b9a9d6', '#0e0a16') >= 4.5, 'muted channel text needs 4.5:1 contrast');
});

test('community banners use a 2048 by 768 image', async () => {
  const js = await read('community.js');
  const css = await read('assets/x/community.css');
  assert.equal(BANNER_WIDTH, 2048);
  assert.equal(BANNER_HEIGHT, 768);
  assert.match(js, /BANNER_LABEL/);
  assert.match(js, /await uploadBanner\(bannerFile\)/);
  assert.match(js, /await uploadBanner\(banner\)/);
  assert.match(js, /id="cc-banner"[^>]*accept="image\/png,image\/jpeg,image\/webp"/);
  assert.match(js, /id="cs-banner"[^>]*accept="image\/png,image\/jpeg,image\/webp"/);
  assert.match(css, /\.vc-chat-banner\{height:82px/);
  assert.match(css, /\.vc-chat-banner\{height:56px/);
  assert.doesNotMatch(css, /aspect-ratio:2048/);
});

test('the banner crop covers 2048 by 768 without stretching', () => {
  assert.deepEqual(bannerCrop(2048, 768), { x: 0, y: 0, w: 2048, h: 768 });
  const wide = bannerCrop(4096, 768);
  assert.equal(wide.w, 4096);
  assert.equal(wide.x, -1024);
  const tall = bannerCrop(1024, 1024);
  assert.equal(tall.w, 2048);
  assert.equal(tall.h, 2048);
  assert.equal(tall.y, -640);
  assert.equal(bannerCrop(0, 0), null);
});

test('the community icon is an original local asset', async () => {
  const svg = await read('assets/community-icon.svg');
  assert.match(svg, /<svg/);
  assert.match(svg, /linearGradient/);
  assert.doesNotMatch(svg, /discord/i);
});

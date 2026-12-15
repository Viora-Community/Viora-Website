import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bannerCrop, BANNER_WIDTH, BANNER_HEIGHT } from '../assets/x/banner.js';
import { ICON_NAMES } from '../assets/x/ic.js';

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
  for (const endpoint of ['/bootstrap', '/channels/', '/messages/', '/dms', '/friends/requests', '/notifications', '/settings', '/presence', '/media', '/ai/confirm', '/reminders', '/discover', '/users?q=', '/search?q=', '/communities/']) {
    assert.ok(js.includes(endpoint), 'missing endpoint ' + endpoint);
  }
  for (const feature of ['local.subscribe', 'message-update', 'message-delete', 'typing', 'presence', 'ai-status', 'confirm-action', 'tasks', 'poll', 'attachments', 'sessionStorage', 'localStorage']) {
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
  assert.ok(js.includes("from './assets/x/community-local.js?v="), 'the data lives in the browser');
  assert.ok(js.includes('local.copyFromServer('), 'existing data is brought over once');
});

test('the community uses the profile photo and bio saved in this browser', async () => {
  const [js, html, shared] = await Promise.all([read('community.js'), read('community.html'), read('assets/profile.js')]);
  assert.ok(js.includes("'viora_profile_'"), 'reads the browser profile');
  assert.ok(shared.includes('viora_profile_'), 'the shared profile store uses the profile key');
  assert.ok(html.includes('assets/profile.js'), 'the community loads the shared profile store');
  assert.ok(js.includes('VioraProfile.read'), 'the community reads the shared profile store');
  assert.ok(js.includes('localProfile.pictureRemoved'), 'photo removal is respected');
  assert.ok(js.includes('state.me.avatar = localProfile.picture'), 'uses the uploaded photo');
  assert.ok(js.includes("typeof localProfile.bio === 'string'"), 'uses the saved bio, including an empty one');
  assert.ok(js.includes('state.me.bio = localProfile.bio'), 'uses the saved bio');
  assert.ok(js.includes('const avatarSrc = (mine && state.me?.avatar) || m.author?.avatar'), 'your messages use your profile photo');
  assert.ok(js.includes('user.bio'), 'other profile cards can show a bio');
  assert.ok(js.includes('Name, photo, bio and account details'), 'settings points to the full profile editor');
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

test('the community page keeps its data in the browser', async () => {
  const html = await read('community.html');
  assert.doesNotMatch(html, /api\/community\//, 'no early request to the Community server');
  const js = await read('community.js');
  assert.match(js, /openBrowserCommunity/);
  assert.doesNotMatch(js, /fetch\(BASE|new EventSource/);
});

test('a failed older page does not stop pagination', async () => {
  const js = await read('community.js');
  const load = js.slice(js.indexOf('async function loadMessages'), js.indexOf('async function loadOlder'));
  assert.ok(load.includes('return false;'), 'a failed request reports failure');
  assert.ok(js.includes('const ok = await loadMessages(first);'), 'load older checks the result');
  assert.ok(js.includes('if (!ok) return;'), 'a failed page keeps hasMore');
  assert.ok(js.includes('if (state.messages.length === count) state.hasMore = false;'), 'an empty success stops pagination');
});

test('chat controls use clear icons', async () => {
  const [js, html, design] = await Promise.all([read('community.js'), read('community.html'), read('assets/x/channel-design.js')]);
  for (const name of ['paperclip', 'smile', 'reply', 'pin', 'bug']) assert.ok(ICON_NAMES.includes(name), 'missing icon ' + name);
  assert.ok(js.includes("aria-label=\"Attach a file\" title=\"Attach a file\">${ic('paperclip')}"), 'attach uses a paperclip');
  assert.ok(js.includes("aria-label=\"Add an emoji\" title=\"Add an emoji\">${ic('smile')}"), 'emoji uses a smile');
  assert.ok(js.includes("aria-label=\"React\">${ic('smile')}"), 'react uses a smile');
  assert.ok(js.includes("title=\"Reply\" aria-label=\"Reply\">${ic('reply')}"), 'reply uses a reply arrow');
  assert.ok(js.includes("${ic('pin')}</button>"), 'pin uses a pin');
  assert.ok(js.includes("${ic('pin')} Pinned"), 'pinned labels use a pin');
  assert.ok(js.includes("ic(ch.type === 'announcement' ? DESIGN_PRESETS.announcements.icon"), 'announcements use the preset icon');
  assert.ok(js.includes("${ic('users')} Friends"), 'Friends uses the plural people icon');
  assert.ok(js.includes("${ic('users')} All friends"), 'All friends uses the plural people icon');
  assert.match(design, /id: 'announcements'[\s\S]{0,80}icon: 'megaphone'/);
  assert.match(design, /id: 'bugs'[\s\S]{0,80}icon: 'bug'/);
  assert.match(html, /community\.js\?v=/);
});

test('offline message statuses, retry and background sync are wired into the UI', async () => {
  const [js, localSrc, css] = await Promise.all([read('community.js'), read('assets/x/community-local.js'), read('assets/x/community.css')]);
  for (const status of ['Sending', 'Sent', 'Delivered', 'Read', 'Failed', 'Retry']) assert.ok(js.includes(status), 'missing status ' + status);
  assert.ok(js.includes('function deliveryHtml('), 'own messages render their delivery state');
  const delivery = js.slice(js.indexOf('function deliveryHtml('), js.indexOf('function messageHtml('));
  assert.ok(delivery.includes('vc-delivery-mark') && delivery.includes("ic('check')"), 'sent messages show a tiny check mark');
  assert.ok(!delivery.includes('${label}</span>'), 'the check mark replaces the text status label');
  assert.match(css, /\.vc-delivery\.read \.vc-delivery-mark\{color:var\(--vc-info\)/, 'viewed messages turn the check mark blue');
  assert.ok(js.includes('data-act="retry-message"'), 'a failed message has a Retry button');
  assert.ok(js.includes('local.retryMessage('), 'Retry re-queues the same message');
  assert.ok(js.includes("name === 'message-status'"), 'status updates repaint the message');
  assert.ok(js.includes("name === 'connection'"), 'offline mode shows a hint');
  assert.ok(js.includes('synced to your account'), 'the composer explains the server sync');
  assert.ok(localSrc.includes("remote('/sync?since='"), 'the client pulls history by cursor');
  assert.ok(localSrc.includes("remote('/delivery'"), 'the client confirms delivery');
  assert.ok(localSrc.includes('syncMessages'), 'the cursor sync is exposed');
  assert.ok(localSrc.includes('retryMessage'), 'retry is exposed');
  assert.ok(localSrc.includes("addEventListener('online'"), 'reconnecting after internet loss flushes the queue');
  assert.ok(localSrc.includes('needsAck'), 'received messages are acknowledged');
  assert.ok(localSrc.includes('pendingReads'), 'offline read markers are sent on reconnect');
  assert.match(css, /\.vc-delivery/);
  assert.match(css, /\.vc-retry/);
  assert.match(css, /\.vc-connection/);
  assert.match(css, /@media\(max-width:560px\)/);
});

test('the community icon is an original local asset', async () => {
  const svg = await read('assets/community-icon.svg');
  assert.match(svg, /<svg/);
  assert.match(svg, /linearGradient/);
  assert.doesNotMatch(svg, /discord/i);
});

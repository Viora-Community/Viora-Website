/* Viora Community. Chats are cached in this browser (assets/x/community-local.js, IndexedDB) for offline use.
   Viora Auth keeps the authoritative message history in its own SQLite database and syncs every device by cursor;
   Backblaze B2 still holds files, profiles and community metadata. localStorage holds only the Viora session
   token plus local design fallbacks. */
import { ic } from './assets/x/ic.js';
import { render as md, esc } from './md.js?v=20261212-9';
import { initVioraMention } from './assets/x/viora-mention.js?v=20261212-3';
import { BANNER_WIDTH, BANNER_HEIGHT, bannerCrop } from './assets/x/banner.js';
import { resolveChannelDesign, designStyle, designReason, DESIGN_PRESETS, COMMUNITY_BRANDS, rankChannelDesigns } from './assets/x/channel-design.js?v=20261212-17';

import { createCommunityStore } from './assets/x/community-store.js?v=20261213-1';
import { createCalls } from './assets/x/calls.js?v=20261223-2';
import { openBrowserCommunity } from './assets/x/community-local.js?v=20261223-13';
import { createCommunityPush, pushState, PUSH_TEXT } from './assets/x/community-push.js?v=20261223-2';
import { unsubscribeDevice } from './assets/x/planner-push.js';
import { initExtras, decorate } from './assets/x/community-extras.js?v=20261223-2';
import { initMore, runCommand, emojiOnly } from './assets/x/community-more.js?v=20261224-1';

const API = 'https://viora-auth-website.onrender.com';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const token = (() => { try { return JSON.parse(localStorage.getItem('viora_session') || 'null')?.token || ''; } catch { return ''; } })();
const account = (() => { try { return JSON.parse(localStorage.getItem('viora_session') || 'null')?.email || ''; } catch { return ''; } })();
const session = (() => { try { return JSON.parse(localStorage.getItem('viora_session') || 'null') || {}; } catch { return {}; } })();
const local = openBrowserCommunity({ api: API, session });
/* Calls. The buttons sit in each chat header; the call itself floats over the page and stays while you browse. */
const calls = createCalls({ local, ic, esc, toast: (m, bad) => toast(m, bad), initials: n => initials(n), colorOf: n => colorOf(n),
  openDM: async (person, options) => { const id = await local.dmWith(person); await refresh(); openDM(id); await startCall(options.video); },
  onChange: () => paintCallBar() });
const chatScope = () => state.view.type === 'channel' ? local.callScope('channel', state.view.channelId) : state.view.type === 'dm' ? local.callScope('dm', state.view.dmId) : Promise.resolve(null);
const callButtons = () => `<button type="button" class="vc-icon" data-more="tools" aria-label="Chat tools: photos, files, links and text size" title="Photos, files and more">${ic('note')}</button><button type="button" class="vc-icon" data-act="call-voice" aria-label="Start a voice call" title="Voice call">${ic('phone')}</button><button type="button" class="vc-icon" data-act="call-video" aria-label="Start a video call" title="Video call">${ic('video')}</button>`;
async function startCall(video) {
  if (!isChat()) return;
  const title = state.view.type === 'channel' ? '#' + (currentChannel()?.name || 'channel') : currentDM()?.name || 'Call';
  const scope = await chatScope();
  await calls.start({ scope, title, video, self: { name: state.me?.name || 'You', avatar: state.me?.avatar || '' } });
}
async function paintCallBar() {
  const scope = await chatScope(), head = $('#view .vc-chat-head');
  $('#view .vc-call-banner')?.remove();
  const count = calls.count(scope);
  if (!head || !count || calls.busyHere(scope)) return;
  head.insertAdjacentHTML('afterend', `<div class="vc-call-banner">${ic('phone')}<span>Call in progress · ${count} ${count === 1 ? 'person' : 'people'}</span><button type="button" class="vc-btn sm" data-act="call-voice">Join</button></div>`);
}
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const state = {
  me: null, communities: [], dms: [], friends: [], savedFriends: [], offline: false, requests: { incoming: [], outgoing: [] }, blocked: [],
  notifications: { items: [], unread: 0 }, reminders: [], discover: [], discoverQuery: '', threadId: '', openThreads: new Set(),
  settings: { notifications: {} }, capabilities: {}, view: { type: 'home' },
  messages: [], hasMore: false, communityDetails: null, memberList: [],
  typing: {}, aiLive: null, friendTab: 'all', friendResults: [], pendingAttachments: [], replyTo: null,
  draft: '', es: null, reconnectTimer: 0, refreshTimer: 0, loadingOlder: false, modalOnClose: null,
  pendingInvite: '', activeEmojiMessage: '', loadingMessages: false, channelFilter: '', bugStatus: 'Open', aiStyleProgress: null, connected: true
};
let messageLoadSeq = 0;
let aiStyleSeq = 0;
const designRevisions = new Map();
const designRevision = id => designRevisions.get(id) || 0;
const bumpDesignRevision = id => designRevisions.set(id, designRevision(id) + 1);
const DESIGN_KEY = 'viora_channel_designs';
const BRAND_KEY = 'viora_community_brands';
function readLocalMap(key) {
  try { const value = JSON.parse(localStorage.getItem(key) || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; }
}
function readLocalProfile() {
  if (window.VioraProfile) return VioraProfile.read(account);
  try {
    const value = JSON.parse(localStorage.getItem('viora_profile_' + String(account || 'local').toLowerCase()) || '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}
function localDesign(channelId) { return readLocalMap(DESIGN_KEY)[channelId] || null; }
function rememberLocalDesign(channelId, design) {
  const map = readLocalMap(DESIGN_KEY);
  if (design?.mode === 'manual' && DESIGN_PRESETS[design.preset]) map[channelId] = { mode: 'manual', preset: design.preset, ...(design.by === 'ai' ? { by: 'ai' } : {}) };
  else delete map[channelId];
  try { localStorage.setItem(DESIGN_KEY, JSON.stringify(map)); } catch {}
}
function forgetLocalDesign(channelId) {
  const map = readLocalMap(DESIGN_KEY); delete map[channelId];
  try { localStorage.setItem(DESIGN_KEY, JSON.stringify(map)); } catch {}
}
function communityBrandId(community) {
  const brand = community?.brand || readLocalMap(BRAND_KEY)[community?.id] || 'viora';
  return COMMUNITY_BRANDS[brand] ? brand : 'viora';
}
function rememberLocalBrand(communityId, brand) {
  const map = readLocalMap(BRAND_KEY);
  if (communityId && COMMUNITY_BRANDS[brand]) map[communityId] = brand; else delete map[communityId];
  try { localStorage.setItem(BRAND_KEY, JSON.stringify(map)); } catch {}
}
function designOf(channel, community) {
  if (!channel) return null;
  const override = channel.design || localDesign(channel.id);
  return resolveChannelDesign(channel, { ...(community || {}), brand: communityBrandId(community) }, override);
}
/* ---------- chat ---------- */
const REACTIONS = ['💜', '😂', '👍', '🔥', '🎉', '😮', '❤️', '👀'];
const AI_SNIPPETS = [
  ['Remind me tomorrow to ', 'Remind me tomorrow to go to the doctor'],
  ['Make a checklist for ', 'Make a checklist for our science project'],
  ['Research ', 'Research the best affordable laptops for students'],
  ['Help us schedule a meeting this weekend', 'Help us schedule a meeting this weekend'],
  ['Email my friend about ', 'Email my friend about my appointment'],
  ['Explain ', 'Explain how artificial intelligence works']
];
const AI_STATUS_STEPS = [
  'Analyzing your request…',
  'Searching for information…',
  'Checking accuracy…',
  'Organizing my thoughts…',
  'Refining my response…',
  'Preparing your answer…'
];
const getMessage = id => state.messages.find(m => m.id === id) || null;
const VIORA_MARK = 'assets/mark.png';

function renderChat() {
  const view = $('#view');
  if (!view) return;
  const oldInput = $('#composer-input');
  if (oldInput) state.draft = oldInput.value;
  if (state.view.type === 'channel' && !currentCommunity()) { state.view = { type: 'home' }; return renderView(); }
  if (state.view.type === 'dm' && !currentDM()) { state.view = { type: 'home' }; return renderView(); }
  const c = currentCommunity(), ch = currentChannel(), dm = currentDM();
  if (ch) return renderDesignedChannel(c, ch);
  const name = dm?.name || 'Conversation';
  const sub = dm ? (dm.type === 'group' ? dm.members.length + ' people' : 'Direct message') : '';
  const headAvatar = avatar({ name: dm?.name || '', avatar: dm?.avatar }, 'sm');
  const banner = c?.bannerUrl ? `<div class="vc-chat-banner"><img src="${esc(c.bannerUrl)}" alt=""></div>` : '';
  view.innerHTML = `<div class="vc-chat">${banner}
    <div class="vc-chat-head">${headAvatar}<div class="vc-row-copy"><b>${esc(name)}</b><small>${esc(sub)}</small></div>
      <span class="vc-chip purple" title="Viora Flash reads a message only when you address it">${ic('bot')} Viora Flash</span>
      <div class="vc-chat-tools">${dm.type === 'group' ? '' : callButtons()}<button type="button" class="vc-icon" data-act="members" aria-label="Members" title="Members">${ic('users')}</button></div>
    </div>
    <div class="vc-chat-scroll" id="chat-scroll"><div class="vc-load-old" id="load-old" hidden><button type="button" class="vc-btn sm ghost" data-act="load-old">Load older messages</button></div><div id="chat-msgs"></div><div class="vc-typing" id="typing-line"></div><div id="ai-live"></div></div>
    ${composerHtml(null, dm, null)}
  </div>`;
  bindChatScroll();
}

function aiStyleProgressHtml(c) {
  const p = state.aiStyleProgress;
  if (!p || p.communityId !== c?.id) return '';
  return `<div class="vc-design-progress" role="status" aria-live="polite"><span class="vc-design-progress-dot" aria-hidden="true"></span>Viora is styling ${p.total === 1 ? 'this channel' : p.total + ' channels'}…</div>`;
}

function renderDesignedChannel(c, ch) {
  const view = $('#view');
  if (!view) return;
  const design = designOf(ch, c);
  const banner = c?.bannerUrl ? `<div class="vc-chat-banner"><img src="${esc(c.bannerUrl)}" alt=""></div>` : '';
  view.innerHTML = `<div class="vc-chat vc-designed" data-design="${esc(design.preset)}" style="${designStyle(design)}">${banner}
    ${channelHeadHtml(c, ch, design)}
    ${designBarHtml(design, ch)}
    ${aiStyleProgressHtml(c)}
    <div id="pinned-slot">${pinnedHtml(ch, design)}</div>
    <div class="vc-chat-scroll" id="chat-scroll">
      <div class="vc-load-old" id="load-old" hidden><button type="button" class="vc-btn sm ghost" data-act="load-old">Load older messages</button></div>${channelIntroHtml(ch, design)}<div id="chat-msgs"></div><div class="vc-typing" id="typing-line"></div><div id="ai-live"></div>
    </div>
    ${composerHtml(ch, null, design)}
  </div>`;
  bindChatScroll();
}

function bindChatScroll() {
  const scroller = $('#chat-scroll');
  if (scroller) scroller.addEventListener('scroll', () => { if (scroller.scrollTop < 70 && state.hasMore && !state.loadingOlder) loadOlder(); });
  if (scroller) {
    scroller.insertAdjacentHTML('afterend', `<div class="vc-latest"><button type="button" class="vc-btn sm" hidden>↓ Latest messages</button></div>`);
    const latest = scroller.nextElementSibling.firstElementChild;
    scroller.addEventListener('scroll', () => { latest.hidden = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 300; });
    latest.onclick = () => { scroller.scrollTop = scroller.scrollHeight; };
  }
  const input = $('#composer-input');
  if (input) { input.dataset.scope = draftScope(); input.value = state.draft = readDraft(input.dataset.scope); state.pendingAttachments = readPending(input.dataset.scope); autoGrow(input); syncMention = initVioraMention(input, $('#composer-form')); }
  renderComposerExtras();
  paintMessages({ stick: true });
  paintCallBar();
}

// The top of a channel's history, so a young channel opens on a welcome instead of blank space.
function channelIntroHtml(ch, design) {
  return `<div class="vc-chan-intro" id="chan-intro" hidden><span class="vc-chan-intro-mark" aria-hidden="true">${ic(design.icon)}</span><h2>Welcome to #${esc(ch.name)}</h2><p>${esc(ch.topic || design.tagline)}</p></div>`;
}

function muteButton(chat) {
  const label = chat?.muted ? 'Unmute' : 'Mute';
  return `<button type="button" class="vc-icon ${chat?.muted ? 'vc-muted-on' : ''}" data-act="toggle-mute" aria-pressed="${!!chat?.muted}" aria-label="${label}" title="${label}">${ic(chat?.muted ? 'belloff' : 'bell')}</button>`;
}
const allChats = () => [...state.communities.flatMap(c => (c.channels || []).map(ch => ['channels', ch])), ...state.dms.map(d => ['dms', d])];
/* The server is told what is muted so it stops pushing about it. */
const mutedIds = () => allChats().filter(([, chat]) => chat.muted).map(([, chat]) => chat.id);
/* People who can be @mentioned in the open chat. */
function chatPeople() {
  const list = state.view.type === 'channel' ? (state.communityDetails?.members || state.memberList || []) : currentDM()?.members || [];
  return list.filter(p => p?.name && p.id !== state.me?.id);
}
async function toggleMute(id = state.view.type === 'channel' ? state.view.channelId : state.view.dmId) {
  const [area, chat] = allChats().find(([, c]) => c.id === id) || [];
  if (!chat) return;
  const on = !chat.muted;
  try { await api(`/${area}/${enc(chat.id)}/mute`, { method: 'POST', body: { on } }); }
  catch (e) { return toast(e.message, true); }
  chat.muted = on; if (on) chat.unread = 0;
  const button = $('#view [data-act="toggle-mute"]'); if (button && id === (state.view.channelId || state.view.dmId)) button.outerHTML = muteButton(chat);
  if (pushState() === 'on') push.saveMuted(mutedIds()).catch(() => {});
  renderRail(); renderSidebar(); renderBadges(); closeModal();
  toast(on ? 'Muted. You will not see an unread count for this chat.' : 'Unmuted.');
}
async function readAll(only = '') {
  const chats = allChats().filter(([, chat]) => only ? chat.id === only : chat.unread > 0);
  for (const [area, chat] of chats) { try { await api(`/${area}/${enc(chat.id)}/read`, { method: 'POST' }); chat.unread = 0; } catch {} }
  renderRail(); renderSidebar(); renderBadges();
}
/* The "New messages" line goes above the first message that arrived since this chat was last open. */
function markNewFrom() {
  if (!state.newCount) return;
  const theirs = state.messages.filter(m => !m.deleted && !m.threadId && m.author?.id !== state.me?.id);
  state.newFrom = theirs.slice(-state.newCount)[0]?.id || '';
  state.newCount = 0;
}
function channelHeadHtml(c, ch, design) {
  const sub = (c?.name || 'Community') + (ch.type === 'private' ? ' · private' : ch.type === 'announcement' ? ' · announcements' : '');
  return `<div class="vc-chat-head vc-design-head">
    <span class="vc-design-mark" aria-hidden="true">${ic(design.icon)}<span class="vc-design-brand-badge">${c?.iconUrl ? `<img src="${esc(c.iconUrl)}" alt="">` : esc(initials(c?.name || 'Viora'))}</span></span>
    <div class="vc-row-copy vc-design-copy">
      <div class="vc-design-title"><b>#${esc(ch.name)}</b><span class="vc-design-name-chip">${esc(design.label)}</span>${ch.type === 'private' ? `<span class="vc-private">${ic('lock')} private</span>` : ''}</div>
      <small title="${esc(sub)}">${esc(ch.topic || design.tagline)}</small>
    </div>
    <span class="vc-chip purple vc-design-ai" title="Viora uses the community name, channel name and topic to choose this design">${ic('sparkle')} Viora styled</span>
    <div class="vc-chat-tools">${canManage() ? `<button type="button" class="vc-icon" data-act="channel-design" aria-label="Channel design" title="Channel design">${ic('palette')}</button>` : ''}${canManage() ? `<button type="button" class="vc-icon" data-act="channel-menu" aria-label="Channel options" title="Channel options">${ic('more')}</button>` : ''}${callButtons()}${muteButton(ch)}<button type="button" class="vc-icon" data-act="members" aria-label="Members" title="Members">${ic('users')}</button></div>
  </div>`;
}

function designBarHtml(design, ch) {
  const controls = designControls(design, ch);
  // Only channels with real controls get a second bar; the others give that height back to the messages.
  if (!controls) return '<div id="design-bar" hidden></div>';
  return `<div class="vc-design-bar" id="design-bar"><div class="vc-design-controls" role="group" aria-label="Channel view controls">${controls}</div></div>`;
}

function designControls(design, ch) {
  const active = state.channelFilter || defaultFilter(design.preset);
  const button = (value, label, icon = '') => `<button type="button" class="vc-design-filter ${active === value ? 'on' : ''}" data-act="design-filter" data-value="${esc(value)}" aria-pressed="${active === value}">${icon ? ic(icon) : ''}${esc(label)}</button>`;
  if (design.preset === 'bugs') return button('all', 'All') + button('open', 'Open') + button('investigating', 'Investigating') + button('fixed', 'Fixed');
  if (design.preset === 'help') return button('all', 'All') + button('unsolved', 'Unsolved') + button('solved', 'Solved');
  if (design.preset === 'requests') return button('new', 'Newest') + button('top', 'Top voted');
  if (design.preset === 'announcements') return button('all', 'All') + button('pinned', 'Pinned');
  if (design.preset === 'showcase') return button('all', 'All posts') + button('media', 'Media only');
  if (design.preset === 'development') return `<button type="button" class="vc-design-filter action" data-act="insert-code">${ic('terminal')} Insert code</button>`;
  return '';
}

function defaultFilter(preset) {
  if (preset === 'requests') return 'new';
  return 'all';
}

function pinnedHtml(ch, design) {
  if (!ch.pinned) return '';
  const item = ch.pinned;
  const content = design.preset === 'bugs' ? bugStatus(item.content).text : item.content;
  return `<div class="vc-pinned-card" role="note" aria-label="Pinned message">
    <div class="vc-pinned-top"><span>${ic('pin')} Pinned ${design.preset === 'announcements' ? 'announcement' : 'message'}</span><span class="vc-count">${esc(item.author || 'Viora member')}</span></div>
    <div class="vc-pinned-body">${md(content || '')}</div>
    <div class="vc-pinned-foot"><span>${item.at ? esc(timeAgo(item.at)) : ''}</span><span class="vc-pinned-actions"><button type="button" class="vc-link" data-act="jump-pin" data-mid="${esc(item.id)}">Jump to message</button>${canManage() ? `<button type="button" class="vc-link" data-act="unpin-message" data-mid="${esc(item.id)}">Unpin</button>` : ''}</span></div>
  </div>`;
}

function refreshPinned() {
  const ch = currentChannel(), slot = $('#pinned-slot');
  if (ch && slot) slot.innerHTML = pinnedHtml(ch, designOf(ch, currentCommunity()));
}

function emptyChannelHtml(design, ch) {
  const cta = design.preset === 'showcase' ? ['Upload a project', 'attach', 'camera'] : design.preset === 'development' ? ['Insert a code block', 'code', 'terminal'] : design.preset === 'announcements' ? (ch.canPost === false ? null : ['Write an announcement', 'focus', 'bolt']) : design.preset === 'bugs' ? ['Report a bug', 'focus', 'warn'] : design.preset === 'requests' ? ['Share an idea', 'focus', 'sparkle'] : design.preset === 'help' ? ['Ask a question', 'focus', 'help'] : ['Write a message', 'focus', 'chat'];
  return `<div class="vc-design-empty">
    <span class="vc-design-empty-mark" aria-hidden="true">${ic(design.icon)}</span>
    <b>${esc(design.emptyTitle)}</b><p>${esc(design.emptyBody)}</p>
    ${cta ? `<div class="vc-design-empty-actions"><button type="button" class="vc-btn sm primary" data-act="design-cta" data-cta="${cta[1]}" ${ch.canPost === false && cta[1] === 'focus' ? 'disabled' : ''}>${ic(cta[2])} ${esc(cta[0])}</button><button type="button" class="vc-btn sm ghost" data-act="snippet" data-text="@Viora ">${ic('sparkle')} Ask Viora</button></div>` : `<div class="vc-design-empty-actions"><span class="vc-chip">${ic('lock')} Only admins and moderators can post here</span></div>`}
    <small>Viora styled this channel as ${esc(design.label.toLowerCase())}.</small>
  </div>`;
}

function loadingChannelHtml(design) {
  return `<div class="vc-design-loading" role="status" aria-live="polite">
    <div class="vc-design-loading-head"><span class="vc-design-read-icon">${ic(design.icon)}</span><div><b>Loading ${esc(design.label.toLowerCase())}…</b><small>Viora is preparing this channel.</small></div></div>
    ${[0, 1, 2].map(i => `<div class="vc-design-skeleton" style="animation-delay:${i * 90}ms"><span class="vc-sk-av"></span><div><span class="vc-sk-line short"></span><span class="vc-sk-line"></span><span class="vc-sk-line"></span></div></div>`).join('')}
  </div>`;
}

function composerHtml(ch, dm, design) {
  const placeholder = ch ? 'Message #' + ch.name : design ? design.placeholder : dm ? 'Message ' + (dm.type === 'group' ? dm.name : dm.members.find(m => m.id !== state.me?.id)?.name || 'your friend') : 'Message #' + (ch?.name || 'channel');
  const tools = design && ch ? composerDesignTools(design, ch) : '';
  return `<div class="vc-composer ${design ? 'vc-design-composer' : ''}"><form id="composer-form" autocomplete="off">
    <div id="reply-bar"></div>
    <div class="vc-ai-menu" id="ai-menu" hidden>${AI_SNIPPETS.map(([text, label]) => `<button type="button" data-act="snippet" data-text="${esc(text)}">${esc(label)}</button>`).join('')}</div>
    ${tools}
    <div class="vc-pending" id="pending"></div>
    <div class="vc-composer-row">
      <button type="button" class="vc-icon" data-act="attach" aria-label="Attach a file" title="Attach a file">${ic('paperclip')}</button>
      <input id="file-input" type="file" hidden multiple accept="audio/webm,audio/mp4,.weba,.m4a,image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,application/pdf,text/plain,text/markdown,application/zip,.md,.txt,.mp4,.webm">
      <button type="button" class="vc-icon" data-act="new-poll" aria-label="Create a poll" title="Create a poll">${ic('layers')}</button>
      <button type="button" class="vc-icon" data-act="new-checklist" aria-label="Create a checklist" title="Create a checklist">${ic('check')}</button>
      <textarea id="composer-input" rows="1" placeholder="${esc(placeholder)}" aria-label="Write a message"></textarea>
      <button type="button" class="vc-icon" data-act="emoji-input" aria-label="Add an emoji" title="Add an emoji">${ic('smile')}</button>
      <button type="button" class="vc-icon" data-more="voice" aria-label="Record a voice message" title="Voice message">${ic('mic')}</button>
      <button type="submit" class="vc-composer-send" id="composer-send" aria-label="Send message">${ic('send')}</button>
    </div>
    <div class="vc-composer-note" id="composer-note">${composerNoteHtml()}</div>
  </form></div>`;
}

let syncMention = () => {}; // redraws the @Viora bubble after code changes the message box
function composerDesignTools(design, ch) {
  if (design.preset === 'bugs') return `<div class="vc-design-compose-bar"><label for="bug-status">Report status</label><select id="bug-status" aria-label="Bug status for the new report">${['Open', 'Investigating', 'Fixed'].map(status => `<option value="${status}" ${state.bugStatus === status ? 'selected' : ''}>${status}</option>`).join('')}</select><span>Viora adds this status to your report.</span></div>`;
  if (design.preset === 'development') return `<div class="vc-design-compose-bar"><span>${ic('terminal')} Code-friendly channel</span><button type="button" class="vc-design-inline-action" data-act="insert-code">${ic('plus')} Insert code block</button><span>Wrap code in triple backticks.</span></div>`;
  if (design.preset === 'requests') return `<div class="vc-design-compose-bar"><span>${ic('sparkle')} Suggestion card</span><span>Members can vote with the vote button on your post.</span></div>`;
  if (design.preset === 'help') return `<div class="vc-design-compose-bar"><span>${ic('help')} Question layout</span><span>When an answer works, mark the question solved.</span></div>`;
  if (design.preset === 'announcements') return `<div class="vc-design-compose-bar"><span>${ic(DESIGN_PRESETS.announcements.icon)} Official announcement</span><span>${ch.canPost === false ? 'Only admins and moderators can post.' : 'Keep it clear. You can pin the post after sending.'}</span></div>`;
  if (design.preset === 'showcase') return `<div class="vc-design-compose-bar"><span>${ic('camera')} Visual post</span><span>Images appear in a larger gallery frame.</span></div>`;
  return '';
}

function autoGrow(input) { if (!input) return; input.style.height = 'auto'; input.style.height = Math.min(174, input.scrollHeight) + 'px'; }

function renderComposerExtras() {
  const pending = $('#pending'), bar = $('#reply-bar'), menu = $('#ai-menu'), input = $('#composer-input'), note = $('#composer-note');
  if (pending) pending.innerHTML = state.pendingAttachments.map((a, i) => `<span class="vc-chip">${ic('note')}<span>${esc(a.name)}</span><button type="button" data-act="remove-attachment" data-index="${i}" aria-label="Remove ${esc(a.name)}">${ic('close')}</button></span>`).join('');
  if (bar) bar.innerHTML = state.threadId ? `<div class="vc-replybar"><span>Replying in a <b>Viora thread</b></span><button type="button" class="vc-icon" data-act="cancel-reply" aria-label="Leave the thread">${ic('close')}</button></div>` : state.replyTo ? `<div class="vc-replybar"><span>Replying to <b>${esc(state.replyTo.author?.name || 'message')}</b>${state.replyTo.content ? ` · <i>${esc(state.replyTo.content.slice(0, 90))}</i>` : ''}</span><button type="button" class="vc-icon" data-act="cancel-reply" aria-label="Cancel reply">${ic('close')}</button></div>` : '';
  writeDraft(input);
  writePending(input?.dataset.scope);
  const typed = input ? input.value.trim().toLowerCase() : '';
  if (menu) menu.hidden = !(typed.startsWith('@') && '@viora'.startsWith(typed));
  const channel = currentChannel();
  const can = !channel || channel.canPost !== false;
  if (input) { input.disabled = !can; input.placeholder = can ? input.placeholder : 'Only admins and moderators can post in this channel'; }
  const send = $('#composer-send'); if (send) send.disabled = !can || (!input?.value.trim() && !state.pendingAttachments.length);
  $$('[data-act="attach"], [data-act="emoji-input"], [data-act="new-poll"], [data-act="new-checklist"]').forEach(b => { b.disabled = !can; });
  if (note) note.innerHTML = can ? composerNoteHtml() : `<span>${ic('lock')} Only admins and moderators can post in an announcement channel.</span>`;
  paintConnection();
  syncMention();
}
function composerNoteHtml() {
  return `<span class="vc-connection" id="vc-connection"${state.connected === false ? '' : ' hidden'}>Offline · will send when you reconnect</span><span class="vc-note-ai" title="Chats are saved in this browser and synced to your account"><b>@Viora</b> asks the AI</span><span class="vc-note-keys"><kbd>Enter</kbd> send · <kbd>Shift</kbd> + <kbd>Enter</kbd> new line</span>`;
}
function paintConnection() {
  const el = document.getElementById('vc-connection');
  if (el) el.hidden = state.connected !== false;
}

function updateComposerState() { renderComposerExtras(); }

function typingHtml() {
  const now = Date.now();
  const names = Object.values(state.typing).filter(t => t.until > now).map(t => t.name);
  if (!names.length) return '';
  return `${esc(names.slice(0, 3).join(', '))} ${names.length === 1 ? 'is' : 'are'} typing…`;
}
function aiStatusLabel(live) {
  if (!live) return '';
  const elapsed = Math.max(0, Date.now() - (live.since || Date.now()));
  return AI_STATUS_STEPS[Math.min(AI_STATUS_STEPS.length - 1, Math.floor(elapsed / 2800))];
}
function aiLiveHtml() {
  if (!state.aiLive || state.aiLive.until < Date.now()) return '';
  return `<div class="vc-ai-status" role="status" aria-live="polite"><span class="vc-ai-mark" aria-hidden="true"><img src="${VIORA_MARK}" alt=""></span><span class="vc-ai-dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="vc-ai-label">${esc(aiStatusLabel(state.aiLive))}</span></div>`;
}
function paintLive() {
  const t = $('#typing-line'), a = $('#ai-live');
  if (t) { const html = typingHtml(); if (t.innerHTML !== html) t.innerHTML = html; }
  if (!a) return;
  const html = aiLiveHtml();
  if (a.innerHTML === html) return;
  const current = a.querySelector('.vc-ai-status');
  const label = state.aiLive && state.aiLive.until >= Date.now() ? aiStatusLabel(state.aiLive) : '';
  const node = current?.querySelector('.vc-ai-label');
  if (current && label && node && node.textContent !== label) { node.textContent = label; return; }
  a.innerHTML = html;
}

function paintMessages({ stick = null } = {}) {
  const holder = $('#chat-msgs');
  if (!holder) return;
  const scope = scopeOfView();
  const ch = currentChannel();
  const design = ch ? designOf(ch, currentCommunity()) : null;
  const scroller = $('#chat-scroll');
  const near = scroller ? scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 160 : true;
  if (!state.messages.length) {
    holder.innerHTML = state.loadingMessages && design ? loadingChannelHtml(design) : design ? emptyChannelHtml(design, ch) : `<div class="vc-empty" style="margin:28px auto;max-width:460px"><b>Say hello</b>Only the people in this conversation can see it.<div style="margin-top:10px;display:flex;justify-content:center;gap:6px;flex-wrap:wrap"><span class="vc-pill">@Viora Remind me tomorrow…</span><span class="vc-pill">@Viora Make a checklist…</span></div></div>`;
    const older = $('#load-old'); if (older) older.hidden = true;
    const intro = $('#chan-intro'); if (intro) intro.hidden = true;
    paintLive();
    return;
  }
  const list = design ? filteredMessages(design, ch) : state.messages;
  const topSort = design?.preset === 'requests' && (state.channelFilter || defaultFilter('requests')) === 'top';
  let html = '', lastDay = '';
  const ids = new Set(state.messages.map(m => m.id)), threads = new Map();
  for (const m of state.messages) if (m.threadId && ids.has(m.threadId)) threads.set(m.threadId, [...(threads.get(m.threadId) || []), m]);
  for (const m of list) {
    if (m.threadId && ids.has(m.threadId)) continue;
    if (!topSort) {
      const day = dayKey(m.createdAt);
      if (day && day !== lastDay) { html += `<div class="vc-date">${esc(dayLabel(m.createdAt))}</div>`; lastDay = day; }
    }
    if (m.id === state.newFrom) html += '<div class="vc-new" role="separator">New messages' + (state.capabilities.ai && currentChannel()?.canPost !== false ? '<button type="button" class="vc-link vc-recap" data-act="snippet" data-text="@Viora Summarize the recent messages here in a few short bullet points.">Ask Viora to recap</button>' : '') + '</div>';
    html += messageHtml(m, design) + threadHtml(m.id, threads.get(m.id), design);
  }
  if (!list.length && design) html = filteredEmptyHtml(design, ch);
  holder.innerHTML = html;
  const older = $('#load-old'); if (older) older.hidden = !state.hasMore;
  const intro = $('#chan-intro'); if (intro) intro.hidden = state.hasMore || !list.length;
  paintLive();
  if (scroller && (stick === true || (stick === null && near))) scroller.scrollTop = scroller.scrollHeight;
}

function threadHtml(id, replies, design = null) {
  if (!replies?.length) return '';
  const open = state.openThreads.has(id), last = replies[replies.length - 1];
  const faces = [...new Map(replies.map(m => [m.ai ? 'viora' : m.author?.id, m])).values()].slice(0, 3).map(m => {
    if (m.ai) return `<i class="vc-face ai"><img src="${VIORA_MARK}" alt=""></i>`;
    const face = (m.author?.id === state.me?.id && state.me?.avatar) || m.author?.avatar;
    return `<i class="vc-face" style="${face ? '' : 'background:' + colorOf(m.author?.name || '')}">${face ? `<img src="${esc(face)}" alt="">` : esc(initials(m.author?.name))}</i>`;
  }).join('');
  const ago = timeAgo(last.createdAt), when = ago === 'now' ? 'just now' : /^\d+[mhd]$/.test(ago) ? ago + ' ago' : ago;
  return `<div class="vc-thread ${open ? 'open' : ''}"><button type="button" class="vc-thread-bar" data-act="thread-toggle" data-thread="${esc(id)}" aria-expanded="${open}"><span class="vc-faces">${faces}</span><b>${replies.length} ${replies.length === 1 ? 'reply' : 'replies'}</b><span>Last reply ${esc(when)}</span></button>${open ? `<div class="vc-thread-body">${replies.map(m => messageHtml(m, design)).join('')}<button type="button" class="vc-thread-reply" data-act="thread-reply" data-thread="${esc(id)}">Reply to Viora…</button></div>` : ''}</div>`;
}


function filteredMessages(design, ch) {
  const filter = state.channelFilter || defaultFilter(design.preset);
  let list = state.messages.filter(m => !m.deleted);
  if (design.preset === 'bugs') {
    if (filter !== 'all') list = list.filter(m => !m.ai && bugStatus(m.content).status.toLowerCase() === filter);
  } else if (design.preset === 'help') {
    if (filter === 'solved') list = list.filter(isSolved);
    if (filter === 'unsolved') list = list.filter(m => !isSolved(m));
  } else if (design.preset === 'showcase') {
    if (filter === 'media') list = list.filter(m => (m.attachments || []).some(a => a.contentType?.startsWith('image/') || a.contentType?.startsWith('video/')));
  } else if (design.preset === 'announcements') {
    if (filter === 'pinned') list = list.filter(m => ch?.pinned?.id === m.id);
  } else if (design.preset === 'requests' && filter === 'top') {
    list = list.slice().sort((a, b) => voteCount(b) - voteCount(a) || new Date(b.createdAt) - new Date(a.createdAt));
  }
  return list;
}

function filteredEmptyHtml(design, ch) {
  const filter = state.channelFilter || defaultFilter(design.preset);
  const text = design.preset === 'bugs' ? 'No ' + filter + ' bug reports right now.' : design.preset === 'help' ? 'No ' + filter + ' questions right now.' : design.preset === 'announcements' && filter === 'pinned' ? (ch?.pinned ? 'The pinned post is above.' : 'No pinned announcement yet. Admins can pin a post from its actions.') : design.preset === 'showcase' ? 'No media posts yet.' : 'Nothing in this view yet.';
  return `<div class="vc-design-empty small"><span class="vc-design-empty-mark">${ic(design.icon)}</span><b>${esc(text)}</b><p>Switch the view to see the rest of the channel.</p><button type="button" class="vc-btn sm ghost" data-act="design-filter" data-value="all">Show all posts</button></div>`;
}

function bugStatus(content) {
  const match = String(content || '').match(/^\s*\[(open|investigating|fixed)\]\s*/i);
  if (!match) return { status: 'Open', text: String(content || '') };
  return { status: titleCase(match[1].toLowerCase()), text: String(content || '').slice(match[0].length) };
}
const isSolved = m => !!m?.reactions?.['✅']?.length;
const voteCount = m => (m?.reactions?.['👍'] || []).length;

/* Delivery state of your own message: a tiny check mark when Sent or Delivered, blue when Read, or Failed with a Retry button. */
function deliveryHtml(m) {
  if (!m || m.deleted || m.ai || !m.status) return '';
  const labels = { sending: 'Sending', sent: 'Sent', delivered: 'Delivered', read: 'Read' };
  if (m.status === 'failed') {
    return `<span class="vc-delivery failed" title="${esc(m.error || 'This message was not sent.')}">Failed<button type="button" class="vc-retry" data-act="retry-message" data-mid="${esc(m.id)}">Retry</button></span>`;
  }
  const label = labels[m.status];
  if (!label) return '';
  const titles = { sending: 'Waiting to reach the server', sent: 'Sent to the server', delivered: 'Delivered to the recipient', read: 'Viewed by everyone' };
  const mark = m.status === 'sending' ? '<i class="vc-delivery-dot" aria-hidden="true"></i>' : `<i class="vc-delivery-mark" aria-hidden="true">${ic('check')}</i>`;
  return `<span class="vc-delivery ${esc(m.status)}" title="${titles[m.status]}" aria-label="${label}" role="img">${mark}</span>`;
}
function messageHtml(m, design = null) {
  if (!m) return '';
  const mine = m.author?.id === state.me?.id;
  if (m.savedOnly) return `<div class="vc-msg vc-design-msg ${mine ? 'own' : ''}" data-mid="${esc(m.id)}"><span class="vc-msg-av" style="background:${colorOf(m.author?.name || '')}">${esc(initials(m.author?.name))}</span><div class="vc-msg-body"><div class="vc-msg-head"><b>${esc(m.author?.name || 'Viora Flash')}</b><span class="vc-chip" title="The server did not return this message. This is the copy saved in this browser.">Saved copy</span><time datetime="${esc(m.createdAt)}">${esc(fmtDate(m.createdAt))} ${esc(fmtTime(m.createdAt))}</time></div><div class="vc-msg-md">${md(m.content || '')}</div>${(m.attachments || []).map(a => `<div class="vc-count">Attachment: ${esc(a.name)}</div>`).join('')}</div></div>`;
  const channel = design ? currentChannel() : null;
  const canDelete = !m.deleted && (mine || (state.view.type === 'channel' && canModerate())) && !m.ai;
  const canEdit = !m.deleted && mine && !m.ai;
  const canRegen = !m.deleted && !!m.ai && !!m.regenerable;
  const canPin = !!design && canManage() && !m.deleted && !m.ai;
  const pinned = !!channel && channel.pinned?.id === m.id;
  const bug = design?.preset === 'bugs' && !m.ai && !m.deleted ? bugStatus(m.content) : null;
  const displayContent = bug ? bug.text : (m.content || '');
  const solved = design?.preset === 'help' && isSolved(m);
  const mySolved = !!m.reactions?.['✅']?.includes(state.me?.id);
  const votes = voteCount(m);
  const myVote = !!m.reactions?.['👍']?.includes(state.me?.id);
  const statusClass = bug ? bug.status.toLowerCase().replace(/\s+/g, '-') : '';
  const avatarSrc = (mine && state.me?.avatar) || m.author?.avatar;
  const av = m.ai ? `<span class="vc-msg-av vc-msg-ai"><img src="${VIORA_MARK}" alt=""></span>` : `<span class="vc-msg-av" style="${avatarSrc ? '' : 'background:' + colorOf(m.author?.name || '')}">${avatarSrc ? `<img src="${esc(avatarSrc)}" alt="" loading="lazy">` : esc(initials(m.author?.name))}</span>`;
  const statusChip = bug ? `<span class="vc-bug-status ${statusClass}">${esc(bug.status)}</span>` : '';
  const bugControl = bug && (mine || canModerate()) ? `<label class="vc-bug-control ${statusClass}"><select data-bug-select data-mid="${esc(m.id)}" aria-label="Change bug status">${['Open', 'Investigating', 'Fixed'].map(status => `<option value="${status}" ${bug.status === status ? 'selected' : ''}>${status}</option>`).join('')}</select></label>` : statusChip;
  const head = `<div class="vc-msg-head"><b>${esc(m.author?.name || 'Viora Flash')}</b>${m.ai ? `<span class="vc-chip purple" style="padding:0 6px;font-size:9.5px">${ic('bot')} AI</span>` : ''}${design?.preset === 'announcements' && !m.ai ? `<span class="vc-announcement-badge">${ic(DESIGN_PRESETS.announcements.icon)} Official</span>` : ''}${pinned ? `<span class="vc-pinned-chip">${ic('pin')} Pinned</span>` : ''}${m.private ? `<span class="vc-private" title="Only you can see this">${ic('lock')} private</span>` : ''}<time datetime="${esc(m.createdAt)}">${esc(fmtTime(m.createdAt))}</time>${m.editedAt ? `<span class="vc-count">(edited)</span>` : ''}${mine ? deliveryHtml(m) : ''}</div>`;
  const reply = m.replyTo ? `<div class="vc-reply"><b>${esc(m.replyTo.author)}</b><span>${esc(m.replyTo.content || 'A message')}</span></div>` : '';
  const ideaRow = design?.preset === 'requests' && !m.ai && !m.deleted ? `<div class="vc-idea-row"><button type="button" class="vc-idea-vote ${myVote ? 'mine' : ''}" data-act="vote-idea" data-mid="${esc(m.id)}" aria-pressed="${myVote}" title="${myVote ? 'Remove your vote' : 'Vote for this idea'}"><span aria-hidden="true">▲</span><b>${votes}</b><small>${votes === 1 ? 'vote' : 'votes'}</small></button><span class="vc-idea-label">${ic('sparkle')} Suggestion</span></div>` : '';
  const bugRow = bug ? `<div class="vc-bug-row">${bugControl}<span class="vc-bug-note">${bug.status === 'Fixed' ? 'This report is closed.' : bug.status === 'Investigating' ? 'The team is looking into this.' : 'Waiting for triage.'}</span></div>` : '';
  const helpRow = design?.preset === 'help' && !m.ai && !m.deleted ? `<div class="vc-help-row">${solved ? `<span class="vc-solved-chip">${ic('check')} Solved by ${m.reactions['✅'].length === 1 ? 'a member' : m.reactions['✅'].length + ' members'}</span>` : `<span class="vc-count">${ic('help')} Not solved yet</span>`}<button type="button" class="vc-btn sm ${solved ? 'ghost' : 'primary'}" data-act="mark-solved" data-mid="${esc(m.id)}">${ic('check')} ${mySolved ? 'Remove my solved mark' : solved ? 'Add my solved mark' : 'Mark solved'}</button></div>` : '';
  const body = m.deleted ? `<div class="vc-deleted">This message was deleted.</div>` : `<div class="vc-msg-md ${design?.preset === 'development' ? 'vc-dev-copy' : ''}${emojiOnly(displayContent) ? ' vc-jumbo' : ''}">${decorate(md(displayContent), ['Viora', ...chatPeople().map(p => p.name), state.me?.name])}</div>`;
  const reactionEntries = !m.deleted && m.reactions ? Object.entries(m.reactions).filter(([emoji]) => !(design?.preset === 'requests' && emoji === '👍') && !(design?.preset === 'help' && emoji === '✅')) : [];
  const reactions = reactionEntries.length ? `<div class="vc-reactions">${reactionEntries.map(([emoji, ids]) => `<button type="button" class="vc-react ${(ids || []).includes(state.me?.id) ? 'mine' : ''}" data-act="react" data-mid="${esc(m.id)}" data-emoji="${esc(emoji)}" title="${ids.length} reaction${ids.length === 1 ? '' : 's'}">${emoji}<em>${ids.length}</em></button>`).join('')}<button type="button" class="vc-react add" data-act="react-menu" data-mid="${esc(m.id)}" aria-label="Add a reaction">${ic('plus')}</button></div>` : '';
  const actions = `<div class="vc-msg-actions">${m.deleted ? '' : `<button type="button" data-act="copy-message" data-mid="${esc(m.id)}" title="Copy text" aria-label="Copy text">${ic('copy')}</button><button type="button" data-act="save-message" data-mid="${esc(m.id)}" title="Save message" aria-label="Save message">${ic('bookmark')}</button>${m.content ? `<button type="button" data-act="forward-message" data-mid="${esc(m.id)}" title="Forward" aria-label="Forward">${ic('send')}</button>` : ''}<button type="button" data-act="react-menu" data-mid="${esc(m.id)}" title="React" aria-label="React">${ic('smile')}</button><button type="button" data-act="reply" data-mid="${esc(m.id)}" title="Reply" aria-label="Reply">${ic('reply')}</button>`}${canRegen ? `<button type="button" data-act="regenerate" data-mid="${esc(m.id)}" title="Regenerate response" aria-label="Regenerate response">${ic('regen')}</button>` : ''}${canPin ? `<button type="button" data-act="${pinned ? 'unpin-message' : 'pin-message'}" data-mid="${esc(m.id)}" title="${pinned ? 'Unpin message' : 'Pin to channel'}" aria-label="${pinned ? 'Unpin message' : 'Pin to channel'}">${ic('pin')}</button>` : ''}${canEdit ? `<button type="button" data-act="edit-message" data-mid="${esc(m.id)}" title="Edit" aria-label="Edit">${ic('edit')}</button>` : ''}${canDelete ? `<button type="button" data-act="delete-message" data-mid="${esc(m.id)}" title="Delete" aria-label="Delete">${ic('trash')}</button>` : ''}</div>`;
  return `<div class="vc-msg vc-design-msg ${m.ai ? 'ai' : ''} ${mine && !m.ai ? 'own' : ''} ${m.deleted ? 'deleted' : ''} ${pinned ? 'pinned' : ''}" data-mid="${esc(m.id)}">${av}<div class="vc-msg-body">${head}${reply}${ideaRow}${bugRow}${body}${helpRow}${attachmentsHtml(m, design)}${tasksHtml(m)}${pollHtml(m)}${actionHtml(m)}${reactions}</div>${actions}</div>`;
}

function attachmentsHtml(m, design = null) {
  if (!m.attachments?.length || m.deleted) return '';
  return `<div class="vc-attachments ${design?.preset === 'showcase' ? 'vc-showcase-grid' : ''}">${m.attachments.map(a => a.contentType?.startsWith('image/') ? `<button type="button" class="vc-attach-img" data-act="lightbox" data-url="${esc(a.url)}" aria-label="Open ${esc(a.name)}"><img src="${esc(a.url)}" alt="${esc(a.name)}" loading="lazy"></button>` : a.contentType?.startsWith('audio/') ? `<audio class="vc-attach-audio" src="${esc(a.url)}" controls preload="metadata" aria-label="${esc(a.name)}"></audio>` : a.contentType?.startsWith('video/') ? `<video class="vc-attach-video" src="${esc(a.url)}" controls preload="metadata" playsinline></video>` : `<a class="vc-attach-file" href="${esc(a.url)}" target="_blank" rel="noopener noreferrer" download="${esc(a.name)}">${ic('note')}<span>${esc(a.name)}</span><small>${fmtSize(a.size)}</small></a>`).join('')}</div>`;
}
function tasksHtml(m) {
  if (!m.tasks?.length || m.deleted) return '';
  return `<div class="vc-tasks">${m.tasks.map(t => `<button type="button" class="vc-task ${t.done ? 'done' : ''}" data-act="task" data-mid="${esc(m.id)}" data-task="${esc(t.id)}"><span class="vc-task-box"></span><span>${esc(t.text)}${t.doneBy ? `<small>Done by ${esc(t.doneBy)}</small>` : ''}</span></button>`).join('')}</div>`;
}
function pollHtml(m) {
  if (!m.poll?.options?.length || m.deleted) return '';
  const total = m.poll.options.reduce((n, o) => n + (o.votes?.length || 0), 0);
  return `<div class="vc-poll"><b>${esc(m.poll.question || 'Vote')}</b>${m.poll.options.map(o => { const n = o.votes?.length || 0, pct = total ? Math.round(n / total * 100) : 0, mine = (o.votes || []).includes(state.me?.id); return `<button type="button" class="vc-poll-opt ${mine ? 'mine' : ''}" data-act="vote" data-mid="${esc(m.id)}" data-option="${esc(o.id)}"><span class="fill" style="width:${pct}%"></span><span>${esc(o.label)}</span><em>${n} · ${pct}%</em></button>`; }).join('')}<div class="vc-count" style="margin-top:6px">${total} vote${total === 1 ? '' : 's'} · vote by clicking an option</div></div>`;
}
function actionHtml(m) {
  const a = m.action;
  if (!a || m.deleted) return '';
  if (a.kind === 'email') {
    const d = a.draft || {};
    const status = a.status === 'confirm' ? '<span class="vc-chip warn">Needs your confirmation</span>' : a.status === 'sent' ? '<span class="vc-chip ok">Sent</span>' : a.status === 'cancelled' ? '<span class="vc-chip">Cancelled</span>' : '<span class="vc-chip bad">Not connected</span>';
    return `<div class="vc-action-card"><header><b>${ic('mail')} Email draft</b>${status}</header><div class="vc-draft"><div><b>To:</b> ${esc(d.to || 'Not selected')}</div><div><b>Subject:</b> ${esc(d.subject || '')}</div><pre>${esc(d.body || '')}</pre></div>${a.status === 'confirm' ? `<div class="vc-action-btns"><button type="button" class="vc-btn sm primary" data-act="confirm-action" data-id="${esc(a.id)}">${ic('mail')} Confirm and send</button><button type="button" class="vc-btn sm ghost" data-act="decline-action" data-id="${esc(a.id)}">Keep as draft</button></div><div class="vc-hint" style="margin-top:6px">Nothing is sent until you confirm.</div>` : a.status === 'unavailable' ? `<div class="vc-hint" style="margin-top:6px">${esc(a.reason || 'No email integration is connected.')} Copy the draft above and send it yourself.</div>` : a.status === 'sent' ? `<div class="vc-hint" style="margin-top:6px">Sent after your confirmation.</div>` : ''}</div>`;
  }
  if (a.kind === 'reminder') {
    const status = a.status === 'due' ? 'Due now' : a.status === 'scheduled' ? 'Scheduled' : titleCase(a.status || '');
    return `<div class="vc-action-card"><header><b>${ic('clock')} Private reminder</b><span class="vc-chip ${a.status === 'due' ? 'warn' : 'purple'}">${esc(status)}</span></header><div class="vc-hint">${a.dueAt ? esc(new Date(a.dueAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) : ''} · only you can see this reminder.</div></div>`;
  }
  return '';
}
/* ---------- navigation and conversation loading ---------- */
function updateHash() {
  let hash = '';
  if (state.view.type === 'channel') hash = '#c=' + enc(state.view.communityId) + '&ch=' + enc(state.view.channelId);
  else if (state.view.type === 'dm') hash = '#dm=' + enc(state.view.dmId);
  try { history.replaceState(null, '', location.pathname + location.search + hash); } catch {}
}
function parseHash() {
  const p = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (p.get('c') && p.get('ch')) return { type: 'channel', communityId: p.get('c'), channelId: p.get('ch') };
  if (p.get('dm')) return { type: 'dm', dmId: p.get('dm') };
  return { type: 'home' };
}
function setView(view) {
  closePops();
  state.view = view;
  state.messages = []; state.hasMore = false; state.typing = {}; state.aiLive = null;
  state.replyTo = null; state.threadId = ''; state.openThreads.clear(); state.pendingAttachments = []; state.draft = ''; state.channel = null; state.newFrom = ''; state.newCount = 0;
  state.communityDetails = null; state.memberList = []; state.channelFilter = ''; state.bugStatus = 'Open'; state.loadingOlder = false;
  state.loadingMessages = view.type === 'channel';
  closeSide(); updateHash(); renderShell(); renderView();
  const scroller = $('#chat-scroll'); if (scroller) scroller.scrollTop = scroller.scrollHeight;
}
function openHome() { setView({ type: 'home' }); }
function openFriends(tab = 'all') { state.friendTab = tab; setView({ type: 'friends' }); if (tab === 'add') searchFriends(state.friendQuery || ''); }
function openChannel(communityId, channelId) {
  const c = communityById(communityId);
  if (!c) return toast('That community is not in your list.', true);
  const ch = channelId ? c.channels.find(x => x.id === channelId) : c.channels.find(x => x.type === 'text') || c.channels[0];
  if (!ch) return toast('This community has no channel you can open.', true);
  const unseen = ch.unread || 0;
  setView({ type: 'channel', communityId: c.id, channelId: ch.id });
  state.newCount = unseen;
  loadCommunityDetails(c.id, true);
  loadMessages();
}
function openCommunity(id) {
  const c = communityById(id);
  if (!c) return openDiscover();
  openChannel(c.id, (c.channels.find(x => x.type === 'text') || c.channels[0])?.id);
}
function openDM(id) {
  if (!state.dms.some(d => d.id === id)) return toast('That conversation is not in your list.', true);
  const unseen = state.dms.find(d => d.id === id)?.unread || 0;
  setView({ type: 'dm', dmId: id });
  state.newCount = unseen;
  loadMessages();
}
function openDiscover() {
  setView({ type: 'discover' });
  api('/discover?q=' + enc(state.discoverQuery || '')).then(d => { state.discover = d.communities || []; if (state.view.type === 'discover') renderView(); }).catch(e => toast(e.message, true));
}
async function openReminders() {
  setView({ type: 'reminders' });
  try { state.reminders = (await api('/reminders')).reminders || []; if (state.view.type === 'reminders') renderView(); } catch (e) { toast(e.message, true); }
}

async function loadMessages(before = '') {
  if (!isChat()) return false;
  const scopeKey = () => state.view.type + ':' + (state.view.channelId || state.view.dmId || '');
  const requestKey = scopeKey(), requestSeq = ++messageLoadSeq;
  const path = state.view.type === 'channel' ? `/channels/${enc(state.view.channelId)}/messages` + (before ? '?before=' + enc(before) : '') : `/dms/${enc(state.view.dmId)}/messages` + (before ? '?before=' + enc(before) : '');
  const stale = () => requestSeq !== messageLoadSeq || requestKey !== scopeKey();
  try {
    const data = await api(path);
    if (stale()) return false;
    const incoming = Array.isArray(data.messages) ? data.messages : [];
    if (before) state.messages = [...incoming, ...state.messages.filter(m => !incoming.some(x => x.id === m.id))];
    else state.messages = incoming;
    state.hasMore = !!data.hasMore;
    state.loadingMessages = false;
    if (data.channel) {
      const c = currentCommunity();
      if (c) { const ch = c.channels.find(x => x.id === data.channel.id); if (ch) Object.assign(ch, data.channel); }
      refreshPinned();
    }
    if (data.conversation) { const i = state.dms.findIndex(d => d.id === data.conversation.id); if (i >= 0) state.dms[i] = { ...state.dms[i], ...data.conversation }; else state.dms.push(data.conversation); }
    if (!before) markNewFrom();
    paintMessages({ stick: !before });
    if (!before) $('#chat-msgs .vc-new')?.scrollIntoView({ block: 'nearest' });
    updateComposerState();
    if (!before) markRead();
  } catch (e) {
    if (requestSeq !== messageLoadSeq || requestKey !== scopeKey()) return false;
    state.loadingMessages = false;
    if (e.status === 403 || e.status === 404) state.messages = [];
    paintMessages();
    toast(e.message, true);
    return false;
  }
  return true;
}

async function loadOlder() {
  if (state.loadingOlder || !state.hasMore || !state.messages.length) return;
  state.loadingOlder = true;
  const scopeKey = state.view.type + ':' + (state.view.channelId || state.view.dmId || '');
  const scroller = $('#chat-scroll');
  const height = scroller?.scrollHeight || 0, top = scroller?.scrollTop || 0;
  const first = state.messages[0]?.id;
  const count = state.messages.length;
  if (!first) { state.loadingOlder = false; return; }
  const ok = await loadMessages(first);
  state.loadingOlder = false;
  if (!ok) return;
  if (scopeKey !== state.view.type + ':' + (state.view.channelId || state.view.dmId || '')) return;
  if (state.messages.length === count) state.hasMore = false;
  if (scroller) scroller.scrollTop = scroller.scrollHeight - height + top;
}

async function loadCommunityDetails(id, quiet = false) {
  try {
    const data = await api(`/communities/${enc(id)}`);
    if (!data.community) return;
    if (state.view.type !== 'channel' || state.view.communityId !== id) return;
    state.communityDetails = { id, members: data.members || [], permissions: data.permissions || {} };
    state.memberList = data.members || [];
    renderMembers(); renderSidebar();
  } catch (e) { if (!quiet) toast(e.message, true); }
}

function pushMessage(m) {
  if (!m || !m.id) return false;
  if (state.messages.some(x => x.id === m.id)) return false;
  state.messages.push(m);
  state.messages.sort((a, b) => (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0) || (Number(a.seq) || 0) - (Number(b.seq) || 0));
  return true;
}

function markRead() {
  if (!isChat()) return;
  if (state.view.type === 'channel') { const ch = currentChannel(); if (ch) ch.unread = 0; }
  else { const dm = currentDM(); if (dm) dm.unread = 0; }
  renderSidebar(); renderBadges();
  const scope = scopeOfView(); if (!scope) return;
  const path = scope.scopeType === 'channel' ? `/channels/${enc(scope.scopeId)}/read` : `/dms/${enc(scope.scopeId)}/read`;
  api(path, { method: 'POST' }).catch(() => {});
}

function bumpUnread(scopeType, scopeId) {
  if (scopeType === 'channel') {
    if (state.view.type === 'channel' && state.view.channelId === scopeId) return;
    for (const c of state.communities) { const ch = c.channels.find(x => x.id === scopeId); if (ch) { if (!ch.muted) ch.unread = (ch.unread || 0) + 1; break; } }
  } else if (scopeType === 'dm') {
    if (state.view.type === 'dm' && state.view.dmId === scopeId) return;
    const dm = state.dms.find(d => d.id === scopeId); if (dm && !dm.muted) dm.unread = (dm.unread || 0) + 1;
  }
  renderSidebar();
}

function pickUnread() {
  const dm = state.dms.find(d => d.unread > 0);
  if (dm) return openDM(dm.id);
  for (const c of state.communities) { const ch = c.channels.find(x => x.unread > 0); if (ch) return openChannel(c.id, ch.id); }
  const c = state.communities.find(x => x.channels.length);
  if (c) openCommunity(c.id); else toast('Nothing unread right now.');
}

/* ---------- sending, typing, attachments ---------- */
const ALLOWED_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'audio/webm', 'audio/mp4', 'application/pdf', 'text/plain', 'text/markdown', 'application/zip'];
const MAX_UPLOAD = 400 * 1024 * 1024; // files in messages, saved in this browser
const MAX_ART = 15 * 1024 * 1024; // icons and banners
const BANNER_LABEL = `${BANNER_WIDTH} × ${BANNER_HEIGHT} px`;
function fileType(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'md') return 'text/markdown';
  if (ext === 'txt' || !file.type && ext === 'txt') return 'text/plain';
  if (ext === 'zip' && !file.type) return 'application/zip';
  if (ext === 'weba') return 'audio/webm';
  if (ext === 'm4a') return 'audio/mp4';
  return file.type || '';
}
async function fitBanner(file) {
  if (!file || !file.type.startsWith('image/')) return file;
  if (file.size > MAX_ART) throw new Error('Banners must be 15 MB or smaller.');
  let bitmap;
  try { bitmap = await createImageBitmap(file); }
  catch { throw new Error('That banner image could not be read.'); }
  if (bitmap.width === BANNER_WIDTH && bitmap.height === BANNER_HEIGHT) { bitmap.close?.(); return file; }
  if (file.type === 'image/gif') {
    bitmap.close?.();
    throw new Error(`GIF banners must be exactly ${BANNER_WIDTH} × ${BANNER_HEIGHT} px. Use a PNG, JPEG or WebP for automatic cropping.`);
  }
  const crop = bannerCrop(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = BANNER_WIDTH; canvas.height = BANNER_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!crop || !ctx) { bitmap.close?.(); throw new Error(`The banner could not be prepared. Use a ${BANNER_LABEL} PNG, JPEG or WebP.`); }
  ctx.fillStyle = '#241441'; ctx.fillRect(0, 0, BANNER_WIDTH, BANNER_HEIGHT);
  ctx.drawImage(bitmap, crop.x, crop.y, crop.w, crop.h);
  bitmap.close?.();
  const toBlob = type => new Promise(resolve => canvas.toBlob(resolve, type, 0.9));
  const blob = (await toBlob('image/webp')) || (await toBlob('image/jpeg'));
  if (!blob) throw new Error(`The banner could not be prepared. Use a ${BANNER_LABEL} PNG, JPEG or WebP.`);
  const base = (file.name || 'banner').replace(/\.[^.]+$/, '') || 'banner', ext = blob.type === 'image/jpeg' ? '.jpg' : '.webp';
  return new File([blob], base + ext, { type: blob.type || 'image/webp', lastModified: Date.now() });
}
async function uploadFile(file, scopeType, scopeId) {
  if (!file) return null;
  const art = scopeType === 'icon' || scopeType === 'banner';
  if (file.size > (art ? MAX_ART : MAX_UPLOAD)) throw new Error(`Files must be ${art ? '15' : '400'} MB or smaller.`);
  if (scopeType === 'icon') file = await shrinkImage(file, 1024 * 1024, 512);
  const contentType = fileType(file);
  if (!ALLOWED_TYPES.includes(contentType)) throw new Error('Use a picture, video, voice recording, PDF, TXT, MD or ZIP file.');
  const out = await api('/media', { method: 'POST', body: { name: file.name, contentType, file, scope: { type: scopeType, id: scopeId || '' } } });
  return out.attachment;
}
/* A large photo is made smaller so it can be saved and sent. GIFs are left alone, as redrawing stops the animation. */
async function shrinkImage(file, limit, side) {
  if (file.size <= limit || !/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 0.85));
  if (!blob || blob.size >= file.size) return file;
  const extension = blob.type === 'image/webp' ? '.webp' : '.png';
  return new File([blob], (file.name || 'picture').replace(/\.[^.]+$/, '') + extension, { type: blob.type });
}
async function uploadBanner(file) { return file ? uploadFile(await fitBanner(file), 'banner', '') : null; }
async function addFiles(files) {
  if (!files?.length || !isChat()) return;
  const room = 5 - state.pendingAttachments.length;
  if (room <= 0) return toast('You can attach up to 5 files to one message.', true);
  const list = [...files].slice(0, room);
  const shared = state.view.type === 'dm' || currentCommunity()?.shared || currentCommunity()?.memberCount > 1;
  for (let file of list) {
    try {
      const scope = state.view.type === 'channel' ? ['channel', state.view.channelId] : ['dm', state.view.dmId];
      toast('Saving ' + file.name + '…');
      if (shared) file = await shrinkImage(file, 5 * 1024 * 1024, 2560);
      const attachment = await uploadFile(file, scope[0], scope[1]);
      if (attachment) state.pendingAttachments.push({ ...attachment, key: attachment.key });
      const sendable = (String(attachment?.contentType).startsWith('image/') ? 5 : 15) * 1024 * 1024;
      if (attachment && shared && file.size > sendable) toast('Saved in this browser only. It is too large to send to other people.', true);
    } catch (e) { toast(e.message, true); }
  }
  renderComposerExtras();
  const input = $('#file-input'); if (input) input.value = '';
}
/* Drag files onto the chat, or paste a picture into it. */
document.addEventListener('change', event => {
  const input = event.target;
  if (!['cs-icon', 'cs-banner'].includes(input.id) || !input.files?.[0]) return;
  const label = input.closest('label');
  let note = label.querySelector('b');
  if (!note) label.append(note = document.createElement('b'));
  note.textContent = '✓ ' + input.files[0].name.slice(0, 24);
  toast('Press Save changes to use it.');
});
const canAttach = () => isChat() && !$('#modal-root')?.childElementCount && !(state.view.type === 'channel' && currentChannel()?.canPost === false);
const dragsFiles = event => [...(event.dataTransfer?.types || [])].includes('Files');
const showDrop = on => $('#app')?.classList.toggle('vc-dropping', on);
document.addEventListener('dragover', event => { if (!dragsFiles(event) || !canAttach()) return; event.preventDefault(); showDrop(true); });
document.addEventListener('dragleave', event => { if (!event.relatedTarget) showDrop(false); });
document.addEventListener('drop', event => {
  showDrop(false);
  if (!dragsFiles(event) || !canAttach()) return;
  event.preventDefault();
  addFiles(event.dataTransfer.files);
});
document.addEventListener('paste', event => {
  const files = event.clipboardData?.files;
  if (!files?.length || !canAttach()) return;
  event.preventDefault();
  addFiles(files);
});
/* Saved messages and unsent text stay in this browser, one set for each account. */
const stored = (name, fallback) => { try { return JSON.parse(localStorage.getItem(name + ':' + (state.me?.id || ''))) ?? fallback; } catch { return fallback; } };
const keep = (name, value) => { try { localStorage.setItem(name + ':' + (state.me?.id || ''), JSON.stringify(value)); return true; } catch { return false; } };
const readSaved = () => stored('viora-saved', []);
const writeSaved = list => keep('viora-saved', list);
function saveMessage(mid) {
  const m = getMessage(mid);
  if (!m) return;
  const list = readSaved();
  if (list.some(x => x.id === mid)) return toast('Already saved.');
  const channel = state.view.type === 'channel';
  const item = { id: mid, text: String(m.content || '').slice(0, 600), author: m.author?.name || 'Viora Flash', where: channel ? '#' + (currentChannel()?.name || 'channel') : currentDM()?.name || 'Direct message',
    scope: state.view.type, scopeId: channel ? state.view.channelId : state.view.dmId, communityId: state.view.communityId || '' };
  toast(writeSaved([item, ...list].slice(0, 200)) ? 'Saved. Find it under Saved messages.' : 'This browser has no room to save that.');
}
function openSaved() {
  const list = readSaved();
  openModal({ title: 'Saved messages', subtitle: 'Kept in this browser', html: list.length ? `<div class="vc-list">${list.map(x => `<div class="vc-saved"><button type="button" class="vc-result" data-act="jump" data-scope="${esc(x.scope)}" data-scope-id="${esc(x.scopeId)}" data-community="${esc(x.communityId)}" data-message="${esc(x.id)}"><span><b>${esc(x.author)} in ${esc(x.where)}</b><small>${esc(x.text || 'Attachment')}</small></span></button><button type="button" class="vc-icon" data-act="unsave-message" data-mid="${esc(x.id)}" aria-label="Remove from saved">${ic('close')}</button></div>`).join('')}</div>` : '<div class="vc-empty">Nothing saved yet. Use the bookmark on any message.</div>' });
}
const draftScope = () => state.view.type === 'channel' ? state.view.channelId : state.view.type === 'dm' ? state.view.dmId : '';
const readDraft = scope => stored('viora-drafts', {})[scope] || '';
const readPending = scope => stored('viora-pending', {})[scope] || [];
function writePending(scope) {
  if (!scope) return;
  const all = stored('viora-pending', {});
  const list = state.pendingAttachments.map(({ key, name, contentType, size }) => ({ key, name, contentType, size }));
  if (list.length) all[scope] = list; else delete all[scope];
  keep('viora-pending', all);
}
function writeDraft(input) {
  const scope = input?.dataset.scope;
  if (!scope) return;
  const drafts = stored('viora-drafts', {});
  if ((drafts[scope] || '') === input.value) return;
  if (input.value) drafts[scope] = input.value; else delete drafts[scope];
  keep('viora-drafts', drafts);
}
/* Phones: swipe right from the left edge for channels, swipe left to close them. */
let swipe = null;
document.addEventListener('touchstart', event => { const t = event.touches[0]; swipe = event.touches.length === 1 && innerWidth <= 860 ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
document.addEventListener('touchend', event => {
  if (!swipe) return;
  const t = event.changedTouches[0], dx = t.clientX - swipe.x, dy = Math.abs(t.clientY - swipe.y), from = swipe.x;
  swipe = null;
  if (Math.abs(dx) < 70 || dy > 50 || $('#modal-root')?.childElementCount) return;
  if (dx > 0 && from < 40) openSide(); else if (dx < 0 && $('#side')?.classList.contains('open')) closeSide();
}, { passive: true });
if (matchMedia('(max-width: 560px)').matches && $('#search-input')) $('#search-input').placeholder = 'Search';
/* Touch screens have no hover, so a tap on a message shows its buttons. */
document.addEventListener('click', event => {
  const message = event.target.closest?.('.vc-msg');
  if (event.target.closest?.('button, a, input, select, video')) return;
  $$('.vc-msg.actions-open').forEach(x => { if (x !== message) x.classList.remove('actions-open'); });
  message?.classList.toggle('actions-open');
});
let typingAt = 0;
function sendTyping() {
  if (!isChat() || Date.now() - typingAt < 2600) return;
  typingAt = Date.now();
  const path = state.view.type === 'channel' ? `/channels/${enc(state.view.channelId)}/typing` : `/dms/${enc(state.view.dmId)}/typing`;
  api(path, { method: 'POST' }).catch(() => {});
}
async function sendMessage(event) {
  event?.preventDefault?.();
  if (!isChat()) return;
  const input = $('#composer-input'), send = $('#composer-send');
  if (!input) return;
  const channel = currentChannel();
  if (state.view.type === 'channel' && channel?.canPost === false) return toast('Only admins and moderators can post here.', true);
  let content = input.value.trim();
  if (!content && !state.pendingAttachments.length) return;
  const command = runCommand(content);
  if (command?.open) { input.value = state.draft = ''; autoGrow(input); renderComposerExtras(); return $(`#composer-form [data-act="${command.open}"]`)?.click(); }
  if (command) content = command.text;
  if (content && channel && !/^\s*(?:\/|@viora\b)/i.test(content) && designOf(channel, currentCommunity()).preset === 'bugs' && !/^\s*\[(open|investigating|fixed)\]/i.test(content)) {
    content = '[' + (state.bugStatus || 'Open') + '] ' + content;
  }
  const body = { content, attachments: state.pendingAttachments.map(a => ({ key: a.key, name: a.name, contentType: a.contentType, size: a.size })) };
  if (state.replyTo) body.replyTo = state.replyTo.id;
  if (state.threadId) {
    body.threadId = state.threadId;
    if (!/@viora\b/i.test(body.content)) body.content = ('@Viora ' + body.content).trim();
    state.openThreads.add(state.threadId);
  }
  const path = state.view.type === 'channel' ? `/channels/${enc(state.view.channelId)}/messages` : `/dms/${enc(state.view.dmId)}/messages`;
  if (send) send.disabled = true;
  try {
    const out = await api(path, { method: 'POST', body });
    pushMessage(out.message);
    state.draft = ''; state.replyTo = null; state.threadId = ''; state.pendingAttachments = []; input.value = '';
    autoGrow(input); renderComposerExtras(); paintMessages({ stick: !body.threadId }); markRead();
  } catch (e) { toast(e.message, true); }
  finally { if (send) send.disabled = false; renderComposerExtras(); input.focus(); }
}

/* ---------- side panels ---------- */
function openSide() { $('#side').classList.add('open'); $('#scrim').hidden = false; }
function closeSide() { $('#side').classList.remove('open'); $('#scrim').hidden = true; }
function toggleMembers() {
  const app = $('#app');
  if (innerWidth > 1180) app.classList.toggle('members-off');
  else app.classList.toggle('members-on');
}
/* ---------- live connection ---------- */
const EVENTS = ['ready', 'message', 'message-update', 'message-delete', 'message-status', 'connection', 'typing', 'presence', 'ai-status', 'notification', 'unread', 'read', 'friend', 'community', 'channel', 'channel-deleted', 'dm', 'community-kick', 'community-delete', 'community-leave', 'call', 'call-ring', 'call-signal', 'call-declined'];
let unsubscribe = null;
function connectStream() {
  unsubscribe ||= local.subscribe((name, data) => { if (EVENTS.includes(name)) handleEvent(name, data); });
}
function inCurrentScope(data) {
  if (state.view.type === 'channel') return data.channelId === state.view.channelId || (data.scopeType === 'channel' && data.scopeId === state.view.channelId);
  if (state.view.type === 'dm') return data.conversationId === state.view.dmId || (data.scopeType === 'dm' && data.scopeId === state.view.dmId);
  return false;
}
function setPresence(userId, status) {
  const apply = list => { const u = list.find(x => x.id === userId); if (u) u.status = status; };
  apply(state.friends); apply(state.dms.flatMap(d => d.members || [])); apply(state.memberList); apply(state.friendResults);
  if (state.communityDetails) apply(state.communityDetails.members);
}
/* A message in another chat pops up with who sent it and what it says; tapping it opens that chat. */
function popMessage({ message: m, conversationId, channelId }) {
  if (document.hidden || m.deleted || state.settings.notifications?.messages === false) return;
  if (!(Date.now() - Date.parse(m.createdAt) < 120e3)) return; // older messages arriving in a sync stay quiet
  const channel = channelId ? state.communities.flatMap(c => c.channels || []).find(c => c.id === channelId) : null;
  const dm = channelId ? null : state.dms.find(d => d.id === conversationId);
  const chatId = channel ? channel.id : conversationId; // a first-ever direct message is not in the list yet
  if (!chatId || (channelId && !channel) || m.author?.id === state.me?.id || mutedIds().includes(chatId) || popMessage.last === m.id) return;
  popMessage.last = m.id;
  const who = (m.author?.name || 'Viora AI') + (channel ? ' in #' + channel.name : '');
  const file = m.attachments?.[0];
  const text = String(m.content || '').replace(/\s+/g, ' ').trim() || (file ? (/image/.test(file.type) ? 'Sent a photo' : /audio/.test(file.type) ? 'Sent a voice message' : /video/.test(file.type) ? 'Sent a video' : 'Sent a file') : 'Sent a message');
  document.querySelector('.vc-msg-pop')?.remove();
  const box = document.createElement('button');
  box.type = 'button'; box.className = 'vc-msg-pop';
  box.innerHTML = `<b></b><span></span>`;
  box.querySelector('b').textContent = who;
  box.querySelector('span').textContent = state.settings.notifications?.previews === false ? 'Sent you a message' : text.slice(0, 160);
  box.onclick = async () => {
    box.remove();
    if (!channel) { if (!dm) await refresh(); openDM(conversationId); }
    else openChannel(state.communities.find(c => (c.channels || []).some(x => x.id === channel.id))?.id, channel.id);
  };
  document.body.append(box);
  setTimeout(() => box.remove(), 6000);
}
function handleEvent(name, data) {
  if (name === 'ready') return;
  if (name.startsWith('call')) return calls.handle(name, data);
  if (name === 'message') {
    const m = data.message;
    if (!m) return;
    if (inCurrentScope(data)) {
      const added = pushMessage(m);
      if (added && m.ai && m.threadId) state.openThreads.add(m.threadId); // a fresh answer opens its own thread
      if (added) { paintMessages(); updateComposerState(); if (!document.hidden && m.author?.id !== state.me?.id) markRead(); }
    } else {
      if (m.author?.id !== state.me?.id || m.ai) {
        if (data.channelId) bumpUnread('channel', data.channelId);
        if (data.conversationId) bumpUnread('dm', data.conversationId);
        popMessage(data);
      }
      scheduleRefresh(1800);
    }
    return;
  }
  if (name === 'message-update') {
    const m = data.message;
    if (!m) return;
    if (inCurrentScope(data)) {
      const i = state.messages.findIndex(x => x.id === m.id);
      if (i >= 0) state.messages[i] = m; else state.messages.push(m);
      const ch = currentChannel(); if (ch?.pinned?.id === m.id) { ch.pinned.content = m.content; refreshPinned(); }
      paintMessages();
    }
    return;
  }
  if (name === 'message-delete') {
    if (inCurrentScope(data)) {
      const m = state.messages.find(x => x.id === data.messageId);
      if (m) { m.deleted = true; m.content = ''; m.attachments = []; m.tasks = null; m.poll = null; }
      const ch = currentChannel(); if (ch?.pinned?.id === data.messageId) { ch.pinned = null; refreshPinned(); }
      paintMessages();
    }
    return;
  }
  if (name === 'message-status') {
    if (inCurrentScope(data) && data.message) {
      const i = state.messages.findIndex(x => x.id === data.message.id);
      if (i >= 0) state.messages[i] = data.message;
      paintMessages();
    }
    return;
  }
  if (name === 'connection') {
    state.connected = data?.online !== false;
    paintConnection();
    return;
  }
  if (name === 'typing') {
    if (data.user && data.user.id !== state.me?.id && inCurrentScope(data)) {
      state.typing[data.user.id] = { name: data.user.name, until: Date.now() + 3500 };
      paintLive();
    }
    return;
  }
  if (name === 'presence') {
    if (data.userId) { setPresence(data.userId, data.status); renderMembers(); renderSidebar(); }
    return;
  }
  if (name === 'ai-status') {
    if (inCurrentScope(data)) {
      state.aiLive = data.state === 'done' ? null : { since: Date.now(), until: Date.now() + 45000 };
      paintLive();
    }
    return;
  }
  if (name === 'notification') {
    const item = data.notification;
    if (item) {
      state.notifications.items = [item, ...(state.notifications.items || [])].slice(0, 80);
      state.notifications.unread = typeof data.unread === 'number' ? data.unread : (state.notifications.unread || 0) + 1;
      renderBadges();
      const l = item.link || {};
      if (!document.hidden && ((l.dmId && inCurrentScope({ conversationId: l.dmId })) || (l.channelId && inCurrentScope({ channelId: l.channelId })))) return markRead();
      if (['mention', 'friend_request', 'friend_accepted', 'community_invite', 'reminder'].includes(item.type)) toast(item.text);
    }
    return;
  }
  if (name === 'read') {
    const chat = data.scopeType === 'dm' ? state.dms.find(d => d.id === data.scopeId) : state.communities.flatMap(x => x.channels || []).find(x => x.id === data.scopeId);
    if (chat) chat.unread = 0;
    state.notifications.items = (state.notifications.items || []).map(n => (data.readIds || []).includes(n.id) ? { ...n, read: true } : n);
    if (typeof data.unread === 'number') state.notifications.unread = data.unread;
    renderSidebar(); renderBadges();
    return;
  }
  if (name === 'unread') {
    if (data.scopeType) bumpUnread(data.scopeType, data.scopeId);
    else if (data.channelId) bumpUnread('channel', data.channelId);
    return;
  }
  if (name === 'friend') { scheduleRefresh(600); return; }
  if (name === 'community') {
    if (data.community && !state.communities.some(c => c.id === data.community.id)) scheduleRefresh(300);
    else scheduleRefresh(800);
    return;
  }
  if (name === 'channel' && data.channel) {
    const c = communityById(data.communityId);
    const ch = c?.channels.find(x => x.id === data.channel.id);
    // The event describes the sender's permissions, so copy only what is the same for everyone.
    if (ch) for (const k of ['name', 'topic', 'type', 'design', 'pinned']) if (k in data.channel) ch[k] = data.channel[k];
    renderShell();
    if (currentChannel()?.id === data.channel.id) renderChat();
    else scheduleRefresh(600);
    return;
  }
  if (name === 'channel-deleted') {
    if (state.view.type === 'channel' && state.view.channelId === data.channelId) openHome();
    else scheduleRefresh(600);
    return;
  }
  if (name === 'dm') { scheduleRefresh(600); return; }
  if (name === 'community-kick' || name === 'community-delete' || name === 'community-leave') {
    if (state.view.type === 'channel' && state.view.communityId === data.communityId) openHome();
    scheduleRefresh(500);
  }
}
function startLive() {
  clearInterval(state.liveTimer);
  state.liveTimer = setInterval(() => { paintLive(); if (state.aiLive && state.aiLive.until < Date.now()) state.aiLive = null; }, 1000);
}
/* ---------- emoji, polls, checklists and the quick switcher ---------- */
const EMOJI = '😀 😂 🤣 😊 😍 😎 🤔 😅 😭 😴 🥳 🤯 👍 👎 👏 🙌 🙏 💪 👀 💜 ❤️ 🔥 ✨ 🎉 🚀 💡 ✅ ❌ ⭐ 📌 🐛 🎮'.split(' ');
function openEmojiPicker(button) {
  const open = document.querySelector('.vc-emoji-picker');
  if (open) return open.remove();
  const rect = button.getBoundingClientRect();
  const pop = document.createElement('div');
  pop.className = 'vc-emoji-pop vc-emoji-picker';
  pop.innerHTML = EMOJI.map(e => `<button type="button" data-act="emoji-pick" data-emoji="${e}" aria-label="Insert ${e}">${e}</button>`).join('');
  pop.style.left = Math.max(8, Math.min(innerWidth - 312, rect.right - 300)) + 'px';
  pop.style.bottom = (innerHeight - rect.top + 8) + 'px';
  document.body.append(pop);
  const close = event => { if (event.target.closest('.vc-emoji-picker, [data-act="emoji-input"]')) return; pop.remove(); document.removeEventListener('click', close); };
  setTimeout(() => document.addEventListener('click', close), 0);
}
function insertText(text) {
  const input = $('#composer-input');
  if (!input || input.disabled) return;
  const start = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? start;
  input.setRangeText(text, start, end, 'end');
  state.draft = input.value; autoGrow(input); renderComposerExtras(); input.focus();
}

async function postExtra(body) {
  if (!isChat()) return;
  const path = state.view.type === 'channel' ? `/channels/${enc(state.view.channelId)}/messages` : `/dms/${enc(state.view.dmId)}/messages`;
  const out = await api(path, { method: 'POST', body });
  if (pushMessage(out.message)) paintMessages({ stick: true });
}
function openListModal({ title, subtitle, label, placeholder, listLabel, rows, min, submit, build }) {
  const card = openModal({ title, subtitle, html: `<form id="list-form">
    <div class="vc-field"><label for="list-title">${label}</label><input id="list-title" maxlength="160" placeholder="${placeholder}" required></div>
    <div class="vc-field"><label for="list-items">${listLabel}</label><textarea id="list-items" rows="5" placeholder="${rows}" required></textarea><div class="vc-hint">One per line, up to 8.</div></div>
    <div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Cancel</button><button type="submit" class="vc-btn primary">${submit}</button></div></form>` });
  card.querySelector('#list-form').onsubmit = async event => {
    event.preventDefault(); event.stopPropagation();
    const heading = card.querySelector('#list-title').value.trim();
    const items = card.querySelector('#list-items').value.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 8);
    if (!heading || items.length < min) return toast(min > 1 ? 'Add a question and at least two options.' : 'Add a title and at least one item.', true);
    const button = event.submitter; if (button) button.disabled = true;
    try { await postExtra(build(heading, items)); closeModal(); }
    catch (e) { toast(e.message, true); if (button) button.disabled = false; }
  };
}
const openPollModal = () => openListModal({ title: 'New poll', subtitle: 'Everyone here can vote.', label: 'Question', placeholder: 'When should we meet?', listLabel: 'Options', rows: 'Friday&#10;Saturday', min: 2, submit: 'Post poll',
  build: (question, options) => ({ content: question, poll: { question, options } }) });
const openChecklistModal = () => openListModal({ title: 'New checklist', subtitle: 'Everyone here can tick items off.', label: 'Title', placeholder: 'Launch day', listLabel: 'Items', rows: 'Write the post&#10;Test the link', min: 1, submit: 'Post checklist',
  build: (title, tasks) => ({ content: title, tasks }) });

initExtras({
  state, ic: name => ic(name), esc, toggleMute, reactions: REACTIONS, markScopeRead: (type, id) => readAll(id),
  isMuted: id => mutedIds().includes(id), avatar: (person, size) => avatar(person, size), people: () => chatPeople(),
  closePops: () => closePops(), openModal: options => openModal(options),
  cancelReply: () => { state.replyTo = null; state.threadId = ''; renderComposerExtras(); }
});

/* Ctrl/⌘ + K: jump to any channel, conversation or page. */
function jumpTargets() {
  return [
    ...state.communities.flatMap(c => (c.channels || []).map(ch => ({ label: '#' + ch.name, hint: c.name, icon: designOf(ch, c).icon, unread: ch.unread || 0, go: () => openChannel(c.id, ch.id) }))),
    ...state.dms.map(d => ({ label: d.name, hint: 'Direct message', icon: 'chat', unread: d.unread || 0, go: () => openDM(d.id) })),
    { label: 'Home', hint: 'Page', icon: 'home', go: openHome },
    { label: 'Friends', hint: 'Page', icon: 'users', go: () => openFriends('all') },
    { label: 'Discover communities', hint: 'Page', icon: 'globe', go: openDiscover },
    { label: 'Reminders', hint: 'Page', icon: 'clock', go: openReminders },
    { label: 'Create a community', hint: 'Action', icon: 'plus', go: openCreateCommunity }
  ].sort((a, b) => (b.unread || 0) - (a.unread || 0));
}
function openJump() {
  if (!token) return;
  const all = jumpTargets();
  let shown = [], index = 0;
  const card = openModal({ title: 'Jump to', subtitle: 'Type, then press Enter', html: `<div class="vc-field"><input id="jump-input" placeholder="Channel, person or page" autocomplete="off" aria-label="Jump to"></div><div class="vc-list vc-jump" id="jump-list"></div>` });
  const input = card.querySelector('#jump-input'), list = card.querySelector('#jump-list');
  const pick = i => { const item = shown[i]; if (!item) return; closeModal(); item.go(); };
  const paint = () => {
    const q = input.value.trim().toLowerCase().replace(/^#/, '');
    shown = all.filter(t => (t.label + ' ' + t.hint).toLowerCase().includes(q)).slice(0, 9);
    index = Math.min(index, Math.max(0, shown.length - 1));
    list.innerHTML = shown.map((t, i) => `<button type="button" class="vc-result ${i === index ? 'on' : ''}" data-i="${i}"><span class="vc-ico-slot">${ic(t.icon)}</span><span style="min-width:0;flex:1"><b>${esc(t.label)}</b><small>${esc(t.hint)}</small></span>${t.unread ? `<span class="vc-badge">${t.unread > 9 ? '9+' : t.unread}</span>` : ''}</button>`).join('') || '<div class="vc-side-empty">Nothing matches.</div>';
  };
  input.oninput = () => { index = 0; paint(); };
  input.onkeydown = event => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); index = (index + (event.key === 'ArrowDown' ? 1 : -1) + shown.length) % (shown.length || 1); paint(); }
    if (event.key === 'Enter') { event.preventDefault(); pick(index); }
  };
  list.onclick = event => { const row = event.target.closest('[data-i]'); if (row) pick(Number(row.dataset.i)); };
  paint();
}
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') { event.preventDefault(); openJump(); }
});

initMore({
  state, ic: name => ic(name), esc, toast: (m, bad) => toast(m, bad), openModal: options => openModal(options), closeModal: () => closeModal(),
  api: (path, options) => api(path, options), addFiles: files => addFiles(files), send: () => sendMessage(),
  dmWith: async person => { const id = await local.dmWith(person); await refresh(); return id; },
  chatTitle: () => state.view.type === 'channel' ? '#' + (currentChannel()?.name || 'channel') : currentDM()?.name || 'Chat'
});

/* ---------- delegated actions ---------- */
function openEmojiPop(button, messageId) {
  document.querySelector('.vc-emoji-pop')?.remove();
  const rect = button.getBoundingClientRect();
  const pop = document.createElement('div');
  pop.className = 'vc-emoji-pop';
  pop.innerHTML = REACTIONS.map(e => `<button type="button" data-act="react" data-mid="${esc(messageId)}" data-emoji="${esc(e)}" aria-label="React with ${esc(e)}">${e}</button>`).join('');
  pop.style.left = Math.max(8, Math.min(innerWidth - 260, rect.left - 80)) + 'px';
  pop.style.top = Math.max(8, rect.top - 48) + 'px';
  document.body.append(pop);
  setTimeout(() => document.addEventListener('click', event => { if (!event.target.closest('.vc-emoji-pop') && !event.target.closest('[data-act="react-menu"]')) pop.remove(); }, { once: true }), 0);
}

function openSideActions() {
  if (state.view.type === 'channel') return openChannelMenu();
  if (state.view.type === 'dm') return openDmMenu();
  openModal({ title: 'Quick actions', subtitle: 'Start something new', html: `<div class="vc-list"><button type="button" class="vc-result" data-act="create-community"><span class="vc-ico-slot">${ic('plus')}</span><span><b>Create a community</b><small>Your own space, channels and roles</small></span></button><button type="button" class="vc-result" data-act="open-discover"><span class="vc-ico-slot">${ic('globe')}</span><span><b>Discover communities</b><small>Join a public community</small></span></button></div>` });
}

async function doAction(act, el, event) {
  const id = el.dataset.id || '', mid = el.dataset.mid || '';
  switch (act) {
    case 'open-home': return openHome();
    case 'open-friends': return openFriends(el.dataset.tab || 'all');
    case 'open-discover': return openDiscover();
    case 'open-reminders': return openReminders();
    case 'open-community': { const c = communityById(id); if (c) return openCommunity(id); const found = state.discover.find(x => x.id === id); if (found) return openCommunityPreview(found); return; }
    case 'friend-invite': return openInviteToFriend(id);
    case 'open-channel': return openChannel(el.dataset.community || state.view.communityId, id);
    case 'open-dm': return openDM(id);
    case 'open-unread': return pickUnread();
    case 'create-community': return openCreateCommunity();
    case 'group-chat': return openGroupChat();
    case 'community-settings': return openCommunitySettings();
    case 'invite': return openInvite();
    case 'new-channel': return openChannelModal();
    case 'channel-menu': return openChannelMenu();
    case 'members': return toggleMembers();
    case 'friend-tab': state.friendTab = el.dataset.tab || 'all'; renderView(); return state.friendTab === 'add' ? searchFriends(state.friendQuery || '') : undefined;
    case 'more-people': return searchFriends(state.friendQuery || '', true);
    case 'add-friend': return sendFriendRequest(id);
    case 'accept-request': return acceptFriend(id);
    case 'decline-request': return declineFriend(id);
    case 'friend-dm': return startDM(id);
    case 'friend-menu': return openFriendMenu(id);
    case 'friend-remove': return removeFriend(id);
    case 'friend-block': return blockFriend(id);
    case 'saved-friend-add': return sendFriendRequest(id);
        case 'unblock': return unblockUser(id);
    case 'profile': return openProfile(id);
    case 'join-community': return joinCommunity(id, el.dataset.visibility || 'public');
    case 'leave-community': return leaveCommunity();
    case 'ask-viora': {
      const c = communityById(el.dataset.community || '') || state.communities.find(x => x.channels.length);
      if (!c) { toast('Create a community first, then ask Viora.'); return; }
      openCommunity(c.id);
      const text = el.dataset.text || '@Viora ';
      setTimeout(() => { const input = $('#composer-input'); if (input) { input.value = text; input.focus(); input.setSelectionRange(text.length, text.length); autoGrow(input); renderComposerExtras(); } }, 350);
      return;
    }
    case 'snippet': { const input = $('#composer-input'); if (input) { const text = el.dataset.text || ''; input.value = /^@/.test(text) ? text : '@Viora ' + text; input.focus(); autoGrow(input); renderComposerExtras(); } return; }
    case 'reminder-help': { const c = state.communities.find(x => x.channels.length); if (c) { openCommunity(c.id); setTimeout(() => { const input = $('#composer-input'); if (input) { input.value = '@Viora Remind me tomorrow to '; input.focus(); autoGrow(input); renderComposerExtras(); } }, 350); } else toast('Create a community first, then ask Viora for a reminder.'); return; }
    case 'attach': { const input = $('#file-input'); if (input) input.click(); return; }
    case 'emoji-input': return openEmojiPicker(el);
    case 'emoji-pick': return insertText(el.dataset.emoji);
    case 'new-poll': return openPollModal();
    case 'new-checklist': return openChecklistModal();
    case 'jump-to': return openJump();
    case 'remove-attachment': state.pendingAttachments.splice(Number(el.dataset.index), 1); renderComposerExtras(); return;
    case 'cancel-reply': state.replyTo = null; state.threadId = ''; renderComposerExtras(); return;
    case 'thread-toggle': { if (!state.openThreads.delete(el.dataset.thread)) state.openThreads.add(el.dataset.thread); paintMessages({ stick: false }); return; }
    case 'thread-reply': state.threadId = el.dataset.thread; state.replyTo = null; renderComposerExtras(); $('#composer-input')?.focus(); return;
    case 'reply': { const m = getMessage(mid); if (m) { state.replyTo = m; state.threadId = ''; renderComposerExtras(); $('#composer-input')?.focus(); const scroll = $('#chat-scroll'); if (scroll) scroll.scrollTop = scroll.scrollHeight; } return; }
    case 'react-menu': { event?.stopPropagation?.(); return openEmojiPop(el, mid); }
    case 'react': return toggleReaction(mid, el.dataset.emoji);
    case 'edit-message': return openEditMessage(mid);
    case 'copy-message': { const m = getMessage(mid); if (m) navigator.clipboard.writeText(m.content || '').then(() => toast('Copied.'), () => toast('Your browser did not allow copying.', true)); return; }
    case 'save-message': return saveMessage(mid);
    case 'open-saved': return openSaved();
    case 'call-voice': return startCall(false);
    case 'call-video': return startCall(true);
    case 'toggle-mute': return toggleMute();
    case 'read-all': return readAll();
    case 'unsave-message': { writeSaved(readSaved().filter(x => x.id !== mid)); return openSaved(); }
    case 'delete-message': return deleteMessageAction(mid);
    case 'retry-message': {
      if (state.view.type === 'channel') return local.retryMessage('channel', state.view.channelId, mid);
      if (state.view.type === 'dm') return local.retryMessage('dm', state.view.dmId, mid);
      return;
    }
    case 'regenerate': return regenerateMessage(mid);
    case 'task': return toggleTaskAction(mid, el.dataset.task);
    case 'vote': return voteAction(mid, el.dataset.option);
    case 'confirm-action': return confirmAIAction(el.dataset.id, 'confirm');
    case 'decline-action': return confirmAIAction(el.dataset.id, 'decline');
    case 'lightbox': return lightbox(el.dataset.url);
    case 'load-old': return loadOlder();
    case 'done-reminder': return doneReminder(id);
    case 'add-dm-member': return openAddDmMember();
    case 'channel-settings': return openChannelModal(currentChannel());
    case 'channel-design': return openChannelDesign();
    case 'channel-delete': return deleteChannelAction();
    case 'design-filter': state.channelFilter = el.dataset.value || 'all'; refreshDesignBar(); paintMessages(); return;
    case 'design-cta': return designCta(el.dataset.cta);
    case 'insert-code': return insertCode();
    case 'pin-message': return pinMessage(mid);
    case 'unpin-message': return pinMessage('');
    case 'mark-solved': return toggleReaction(mid, '✅');
    case 'vote-idea': return toggleReaction(mid, '👍');
    case 'jump-pin': return jumpToPinned(mid);
    case 'notif': return followNotification(id);
    case 'mark-notifs': return markNotificationsRead();
    case 'push-on': return enablePush();
    case 'push-later': return hidePushBanner();
    case 'members-close': return closeMembers();
    case 'jump': return jumpToResult(el);
    case 'copy-text': return copyText(el.dataset.text || '');
    case 'open-link': { if (el.dataset.href) location.href = el.dataset.href; return; }
    default: return;
  }
}

document.addEventListener('click', event => {
  const el = event.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (!act) return;
  event.preventDefault();
  doAction(act, el, event).catch(e => toast(e.message || 'That action failed.', true));
});

/* ---------- submit, typing and change events ---------- */
document.addEventListener('submit', async event => {
  const form = event.target;
  if (form.id === 'search-form') { event.preventDefault(); return runGlobalSearch($('#search-input')?.value.trim() || ''); }
  if (form.id === 'composer-form') { event.preventDefault(); return sendMessage(event); }
  if (form.id === 'friend-search-form') {
    event.preventDefault();
    return searchFriends(($('#friend-search')?.value || '').trim());
  }
  if (form.id === 'discover-form') {
    event.preventDefault();
    state.discoverQuery = ($('#discover-q')?.value || '').trim();
    try { state.discover = (await api('/discover?q=' + enc(state.discoverQuery))).communities || []; if (state.view.type === 'discover') renderView(); } catch (e) { toast(e.message, true); }
    return;
  }
  if (form.id === 'join-code-form') {
    event.preventDefault();
    const code = ($('#join-code')?.value || '').trim();
    if (!code) return toast('Paste an invitation code first.', true);
    try { const data = await api('/invites/join', { method: 'POST', body: { code } }); await refresh(); closeModal(); toast('You joined ' + (data.community?.name || 'the community') + '.'); if (data.community?.id) openCommunity(data.community.id); }
    catch (e) { toast(e.message, true); }
    return;
  }
});

document.addEventListener('input', event => {
  const el = event.target;
  if (el.id === 'composer-input') {
    state.draft = el.value; autoGrow(el); renderComposerExtras(); sendTyping();
  }
  if (el.id === 'friend-search') { clearTimeout(friendSearchTimer); const q = el.value.trim(); friendSearchTimer = setTimeout(() => searchFriends(q), 180); }
  if (el.id === 'search-input') { clearTimeout(quickTimer); const q = el.value.trim(); if (q.length >= 2) quickTimer = setTimeout(() => quickSearch(q), 260); else $('#quick-results').hidden = true; }
});
document.addEventListener('change', event => {
  const el = event.target;
  if (el.id === 'bug-status') state.bugStatus = el.value;
  if (el.matches?.('[data-bug-select]')) setBugStatus(el.dataset.mid, el.value);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    if (document.querySelector('.vc-emoji-pop')) return closePops();
    if (!$('#lightbox')?.hidden) { $('#lightbox').hidden = true; return; }
    if (!$('#quick-results')?.hidden) { $('#quick-results').hidden = true; return; }
    if ($('#modal-root')?.children.length) { closeModal(); return; }
    closeSide();
  }
  if (event.target?.id === 'composer-input' && event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendMessage(event); }
});
document.addEventListener('change', event => {
  const el = event.target;
  if (el.id === 'file-input') { addFiles(el.files).catch(e => toast(e.message, true)); }
  if (el.dataset?.pref) saveNotificationPref(el.dataset.pref, el.checked);
});
let quickTimer = 0;
/* ---------- friends ---------- */
let friendSearchSeq = 0, friendSearchTimer = 0;
function paintFriendResults() { const holder = $('#friend-results'); if (holder) holder.innerHTML = renderFriendResults(); }
/* An empty search lists everyone who has signed up. */
async function searchFriends(q, more = false) {
  clearTimeout(friendSearchTimer);
  const seq = ++friendSearchSeq;
  const offset = more ? state.friendResults.length : 0;
  if (q !== state.friendQuery && !more) state.friendResults = [];
  state.friendQuery = q;
  state.friendSearching = true;
  paintFriendResults();
  try {
    const out = await api('/users?q=' + enc(q) + (offset ? '&offset=' + offset : ''));
    if (seq !== friendSearchSeq) return;
    const users = out.users || [];
    state.friendResults = more ? [...state.friendResults, ...users.filter(u => !state.friendResults.some(x => x.id === u.id))] : users;
    state.friendTotal = out.total ?? state.friendResults.length;
    state.friendMore = !!out.hasMore;
  } catch (e) { if (seq !== friendSearchSeq) return; toast(e.message, true); }
  state.friendSearching = false;
  paintFriendResults();
}

/* Show the result of a friend action at once, then confirm it with the server. */
const busyFriends = new Set();
async function friendAction(userId, apply, request, done) {
  if (!userId || busyFriends.has(userId)) return;
  busyFriends.add(userId);
  const user = userById(userId) || { id: userId, name: 'Viora user' };
  const before = { friends: state.friends, requests: state.requests, friendResults: state.friendResults };
  apply(user);
  renderBadges(); renderSidebar();
  if (state.view.type === 'friends') renderView();
  try {
    const out = await request();
    toast(done(out, user));
  } catch (e) { Object.assign(state, before); toast(e.message, true); if (state.view.type === 'friends') renderView(); }
  finally { busyFriends.delete(userId); }
  await refresh();
}
const without = (list, id) => list.filter(u => u.id !== id);
function nowFriends(user) {
  state.friends = [...without(state.friends, user.id), { id: user.id, name: user.name, avatar: user.avatar || '', status: user.status || 'offline' }];
  state.requests = { incoming: without(state.requests.incoming, user.id), outgoing: without(state.requests.outgoing, user.id) };
}
function sendFriendRequest(userId) {
  if (state.requests.incoming.some(u => u.id === userId)) return acceptFriend(userId);
  return friendAction(userId, user => {
    state.requests = { ...state.requests, outgoing: [...without(state.requests.outgoing, userId), user] };
  }, () => api('/friends/requests', { method: 'POST', body: { userId } }),
  out => out.accepted ? 'You are friends now.' : out.already ? 'You are already friends.' : 'Friend request sent.');
}
function acceptFriend(userId) {
  return friendAction(userId, nowFriends, () => api(`/friends/requests/${enc(userId)}/accept`, { method: 'POST' }), () => 'You are friends now.');
}
function declineFriend(userId) {
  return friendAction(userId, () => {
    state.requests = { ...state.requests, incoming: without(state.requests.incoming, userId) };
  }, () => api(`/friends/requests/${enc(userId)}/decline`, { method: 'POST' }), () => 'Request declined.');
}
async function removeFriend(userId) {
  if (!await confirmDialog('Remove friend', 'They will no longer be able to message you directly. You can send a new request later.', 'Remove friend')) return;
  return friendAction(userId, () => {
    state.friends = without(state.friends, userId);
  }, async () => { await api(`/friends/${enc(userId)}`, { method: 'DELETE' }); }, () => 'Friend removed.');
}
async function blockFriend(userId) {
  if (!await confirmDialog('Block this person', 'They cannot message you, send a friend request, or invite you to a community. Existing friendship is removed.', 'Block user')) return;
  return friendAction(userId, () => {
    state.friends = without(state.friends, userId);
    state.requests = { incoming: without(state.requests.incoming, userId), outgoing: without(state.requests.outgoing, userId) };
    state.friendResults = without(state.friendResults, userId);
  }, async () => { await api(`/block/${enc(userId)}`, { method: 'POST' }); }, () => 'User blocked.');
}
async function unblockUser(userId) {
  try { await api(`/block/${enc(userId)}`, { method: 'DELETE' }); toast('User unblocked.'); await refresh(); await searchFriends(state.friendQuery || ''); if (state.view.type === 'friends') renderView(); }
  catch (e) { toast(e.message, true); }
}
async function startDM(userId) {
  try { const out = await api('/dms', { method: 'POST', body: { userId } }); await refresh(); openDM(out.conversation.id); }
  catch (e) { toast(e.message, true); }
}

/* ---------- message actions ---------- */
async function toggleReaction(mid, emoji) {
  const scope = scopeOfView(); if (!scope || !emoji) return;
  document.querySelector('.vc-emoji-pop')?.remove();
  try {
    const out = await api(`/messages/${enc(mid)}/reactions`, { method: 'POST', body: { ...scope, emoji } });
    const i = state.messages.findIndex(m => m.id === mid); if (i >= 0) state.messages[i] = out.message;
    paintMessages();
  } catch (e) { toast(e.message, true); }
}
function openEditMessage(mid) {
  const m = getMessage(mid); if (!m) return;
  const card = openModal({ title: 'Edit message', subtitle: 'The channel will show that it was edited.', html: `<form id="edit-message-form"><div class="vc-field"><label for="edit-text">Message</label><textarea id="edit-text" maxlength="4000">${esc(m.content)}</textarea></div><div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Cancel</button><button type="submit" class="vc-btn primary">Save changes</button></div></form>` });
  card.querySelector('#edit-message-form').onsubmit = async event => {
    event.preventDefault();
    const content = card.querySelector('#edit-text').value.trim();
    if (!content) return toast('A message cannot be empty.', true);
    const scope = scopeOfView(); if (!scope) return;
    try { const out = await api(`/messages/${enc(mid)}`, { method: 'PATCH', body: { ...scope, content } }); const i = state.messages.findIndex(x => x.id === mid); if (i >= 0) state.messages[i] = out.message; const ch = currentChannel(); if (ch?.pinned?.id === mid) { ch.pinned.content = out.message.content; refreshPinned(); } closeModal(); paintMessages(); toast('Message edited.'); }
    catch (e) { toast(e.message, true); }
  };
}
async function deleteMessageAction(mid) {
  const scope = scopeOfView(); if (!scope) return;
  if (!await confirmDialog('Delete message', 'This removes the message for everyone in this conversation. This cannot be undone.', 'Delete')) return;
  try {
    await api(`/messages/${enc(mid)}`, { method: 'DELETE', body: scope });
    const m = state.messages.find(x => x.id === mid);
    if (m) { m.deleted = true; m.content = ''; m.attachments = []; m.tasks = null; m.poll = null; }
    const ch = currentChannel(); if (ch?.pinned?.id === mid) { ch.pinned = null; refreshPinned(); }
    paintMessages(); toast('Message deleted.');
  } catch (e) { toast(e.message, true); }
}
async function regenerateMessage(mid) {
  const scope = scopeOfView();
  const message = getMessage(mid);
  if (!scope || !message?.ai || state.aiLive) return;
  const button = document.querySelector('[data-act="regenerate"][data-mid="' + CSS.escape(mid) + '"]');
  if (button) button.disabled = true;
  state.aiLive = { since: Date.now(), until: Date.now() + 60000 };
  paintLive();
  try {
    const out = await api('/ai/regenerate', { method: 'POST', body: { ...scope, messageId: mid } });
    const i = state.messages.findIndex(m => m.id === mid);
    if (i >= 0 && out.message) state.messages[i] = out.message;
    paintMessages();
    toast('Viora wrote a new response.');
  } catch (e) { toast(e.message, true); }
  finally { if (button) button.disabled = false; state.aiLive = null; paintLive(); }
}
async function toggleTaskAction(mid, taskId) {
  const scope = scopeOfView(); if (!scope) return;
  try { const out = await api(`/messages/${enc(mid)}/tasks/${enc(taskId)}`, { method: 'POST', body: scope }); const i = state.messages.findIndex(m => m.id === mid); if (i >= 0) state.messages[i] = out.message; paintMessages(); }
  catch (e) { toast(e.message, true); }
}
async function voteAction(mid, optionId) {
  const scope = scopeOfView(); if (!scope) return;
  try { const out = await api(`/messages/${enc(mid)}/vote`, { method: 'POST', body: { ...scope, optionId } }); const i = state.messages.findIndex(m => m.id === mid); if (i >= 0) state.messages[i] = out.message; paintMessages(); }
  catch (e) { toast(e.message, true); }
}
async function confirmAIAction(actionId, decision) {
  try {
    const out = await api('/ai/confirm', { method: 'POST', body: { actionId, decision } });
    closeModal();
    toast(decision === 'decline' ? 'Draft cancelled. Nothing was sent.' : out.action?.status === 'sent' ? 'Email sent.' : out.action?.status === 'unavailable' ? 'No email integration is connected, so the draft was kept.' : 'Done.');
    await loadMessages();
  } catch (e) { toast(e.message, true); }
}

/* ---------- reminders and notifications ---------- */
async function doneReminder(id) {
  try { await api(`/reminders/${enc(id)}/done`, { method: 'POST' }); state.reminders = state.reminders.filter(r => r.id !== id); renderView(); renderSidebar(); toast('Reminder completed.'); }
  catch (e) { toast(e.message, true); }
}
async function markNotificationsRead(ids) {
  try { await api('/notifications/read', { method: 'POST', body: ids ? { ids } : {} }); state.notifications.items = (state.notifications.items || []).map(n => !ids || ids.includes(n.id) ? { ...n, read: true } : n); state.notifications.unread = ids ? Math.max(0, state.notifications.unread - ids.length) : 0; renderBadges(); }
  catch (e) { toast(e.message, true); }
}
async function followNotification(id) {
  const item = (state.notifications.items || []).find(n => n.id === id);
  if (!item) return;
  markNotificationsRead([id]);
  closeModal();
  const link = item.link || {};
  if (link.channelId) {
    const c = link.communityId ? communityById(link.communityId) : state.communities.find(x => x.channels.some(ch => ch.id === link.channelId));
    if (c) return openChannel(c.id, link.channelId);
  }
  if (link.dmId) return openDM(link.dmId);
  if (link.code) return openJoinInvite(link.code);
  if (item.type === 'friend_request' || item.type === 'friend_accepted') return openFriends(item.type === 'friend_request' ? 'pending' : 'all');
  if (item.type === 'reminder') return openReminders();
  openNotifications();
}
async function saveNotificationPref(key, value) {
  try {
    await api('/settings', { method: 'PATCH', body: { notifications: { [key]: value } } });
    state.settings.notifications = { ...(state.settings.notifications || {}), [key]: value };
    if (pushState() === 'on') await push.savePrefs({ [key]: value });
  } catch (e) { toast(e.message, true); }
}

/* ---------- phone and tablet notifications ---------- */
const push = createCommunityPush({ api: API, token });
const PUSH_LATER = 'viora_community_push_later';
const pushButton = state => state === 'off' || state === 'install'
  ? `<button type="button" class="vc-btn primary" data-act="push-on">${state === 'off' ? 'Turn on' : 'How to turn on'}</button>` : '';
function pushRow() {
  const now = pushState();
  return `<div class="vc-push-row"><span><b>On this phone, tablet or computer</b><small data-push-status>${esc(PUSH_TEXT[now])}</small></span>${pushButton(now)}</div>`;
}
function paintPushBanner() {
  const box = $('#push-banner');
  if (!box) return;
  const now = pushState();
  let later = false; try { later = !!localStorage.getItem(PUSH_LATER); } catch {}
  box.hidden = later || (now !== 'off' && now !== 'install');
  if (!box.hidden) box.innerHTML = `<span data-push-status>${esc(PUSH_TEXT[now])}</span>${pushButton(now)}<button type="button" class="vc-btn ghost" data-act="push-later">Not now</button>`;
}
function hidePushBanner() {
  try { localStorage.setItem(PUSH_LATER, '1'); } catch {}
  $('#push-banner').hidden = true;
}
async function enablePush() {
  let result;
  try { result = await push.enable(state.settings.notifications, mutedIds()); }
  catch (e) { toast(e.message || 'Notifications could not be turned on. Please try again.', true); return; }
  document.querySelectorAll('[data-push-status]').forEach(el => { el.textContent = PUSH_TEXT[result]; });
  if (result !== 'on') return;
  document.querySelectorAll('.vc-push-row [data-act="push-on"]').forEach(el => el.remove());
  paintPushBanner();
  toast(PUSH_TEXT.on);
}
/* Already allowed: make sure the server still has this device. Once per visit is enough. */
function startPush() {
  paintPushBanner();
  const key = 'viora_community_push_synced_' + account;
  try { if (sessionStorage.getItem(key)) return; } catch {}
  if (pushState() !== 'on') return;
  push.connect(state.settings.notifications, mutedIds()).then(ok => { if (ok) sessionStorage.setItem(key, '1'); }).catch(() => {});
}

/* ---------- search ---------- */
async function runGlobalSearch(q) {
  if (!q || q.length < 2) return toast('Type at least two letters to search.', true);
  clearTimeout(quickTimer);
  $('#quick-results').hidden = true;
  try {
    const data = await api('/search?q=' + enc(q));
    const results = data.results || [];
    openModal({
      title: 'Search results', subtitle: q, wide: true,
      html: results.length ? results.map(r => `<button type="button" class="vc-result" data-act="jump" data-scope="${esc(r.scopeType)}" data-scope-id="${esc(r.scopeId)}" data-community="${esc(r.communityId || '')}" data-message="${esc(r.messageId)}"><span class="vc-ico-slot">${ic(r.scopeType === 'dm' ? 'chat' : 'search')}</span><span style="min-width:0;flex:1"><b>${esc(r.author)} in ${esc(r.scopeType === 'dm' ? r.channelName : '#' + r.channelName)}</b><small>${esc(r.content)}</small></span><time>${esc(timeAgo(r.createdAt))}</time></button>`).join('') : `<div class="vc-empty"><b>No messages found</b>Try another word, or search for people and communities in the bar above.</div>`,
      html2: ''
    });
  } catch (e) { toast(e.message, true); }
}
async function quickSearch(q) {
  const box = $('#quick-results'); if (!box) return;
  try {
    const [people, communities] = await Promise.all([api('/users?q=' + enc(q)), api('/discover?q=' + enc(q))]);
    const users = (people.users || []).slice(0, 4), list = (communities.communities || []).slice(0, 4);
    if (!users.length && !list.length) { box.innerHTML = '<div class="vc-side-empty">No people or communities match.</div>'; box.hidden = false; return; }
    box.innerHTML = `${list.length ? `<h6>Communities</h6>${list.map(c => `<button type="button" data-act="open-community" data-id="${esc(c.id)}">${avatar({ name: c.name, avatar: c.iconUrl }, 'sm')}<span style="min-width:0;flex:1"><b style="font-size:12.5px;display:block">${esc(c.name)}</b><small>${c.memberCount} members · ${esc(c.visibility)}</small></span></button>`).join('')}` : ''}${users.length ? `<h6>People</h6>${users.map(u => `<button type="button" data-act="profile" data-id="${esc(u.id)}">${avatar(u, 'sm')}<span style="min-width:0;flex:1"><b style="font-size:12.5px;display:block">${esc(u.name)}</b><small>${esc(statusLabel(u))}${u.friend ? ' · friend' : ''}</small></span></button>`).join('')}` : ''}<h6>Messages</h6><button type="button" data-act="jump" data-scope="search" data-scope-id="" data-community="" data-message=""><span class="vc-ico-slot">${ic('search')}</span><span style="flex:1"><b style="font-size:12.5px;display:block">Search messages for “${esc(q)}”</b><small>Press Enter</small></span></button>`;
    box.hidden = false;
  } catch { box.hidden = true; }
}
function jumpToResult(el) {
  const scope = el.dataset.scope, scopeId = el.dataset.scopeId, messageId = el.dataset.message, communityId = el.dataset.community;
  closeModal();
  if (scope === 'search' || !scope || !scopeId) return toast('Press Enter to search messages.', true);
  if (scope === 'channel') { const c = communityById(communityId) || state.communities.find(x => x.channels.some(ch => ch.id === scopeId)); if (!c) return toast('That community is no longer in your list.', true); openChannel(c.id, scopeId); }
  else openDM(scopeId);
  let tries = 0;
  const seek = async () => {
    const node = document.querySelector(`[data-mid="${CSS.escape(messageId)}"]`);
    if (node) { node.classList.add('highlight'); node.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }); setTimeout(() => node.classList.remove('highlight'), 2600); return; }
    if (tries++ > 30) return;
    if (state.hasMore && !state.loadingOlder && state.messages.length) { try { await loadOlder(); } catch {} }
    setTimeout(seek, 300);
  };
  setTimeout(seek, 450);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied.'); }
  catch { const box = document.createElement('textarea'); box.value = text; document.body.append(box); box.select(); try { document.execCommand('copy'); toast('Copied.'); } catch { toast('Copy the text yourself.', true); } box.remove(); }
}
/* ---------- community creation, invites, joining ---------- */
function openCreateCommunity() {
  const card = openModal({
    title: 'Create a community', subtitle: 'A home for your people, with channels, roles and Viora AI inside.',
    html: `<form id="create-community-form">
      <div class="vc-form-grid"><div class="vc-field span2"><label for="cc-name">Name</label><input id="cc-name" maxlength="60" placeholder="Makers Guild" required></div>
      <div class="vc-field span2"><label for="cc-desc">Description</label><textarea id="cc-desc" maxlength="300" placeholder="What is this community about?"></textarea></div>
      <div class="vc-field"><label for="cc-visibility">Who can join</label><select id="cc-visibility"><option value="public">Public — anyone can join</option><option value="private">Private — invitation only</option></select></div>
              <div class="vc-field"><label for="cc-brand">Brand theme</label><select id="cc-brand">${Object.values(COMMUNITY_BRANDS).map(brand => `<option value="${brand.id}">${esc(brand.label)}</option>`).join('')}</select><div class="vc-hint">Channels inherit this palette, type and logo. Viora violet is the default.</div></div>
      <div class="vc-field span2"><label for="cc-channels">Extra text channels</label><input id="cc-channels" placeholder="projects, music, help"><div class="vc-hint">Separate names with commas. General and announcements are added for you. Viora styles every channel by purpose.</div></div>
      <div class="vc-field span2"><label>Icon (optional)</label><label class="vc-file-drop" for="cc-icon">${avatar({ name: 'Viora' }, 'lg')}<div><b>Choose an icon</b><small>PNG, JPEG, WebP or GIF · up to 5 MB</small></div><input id="cc-icon" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label></div>
      <div class="vc-field span2"><label>Banner (optional)</label><label class="vc-file-drop" for="cc-banner"><span class="vc-ico-slot" style="width:44px;height:44px;border-radius:11px;background:var(--vc-raised);display:grid;place-items:center;color:var(--vc-accent-2)">${ic('camera')}</span><div><b>Choose a banner</b><small>${BANNER_LABEL}. PNG, JPEG or WebP. The image is cropped to fit.</small></div><input id="cc-banner" type="file" accept="image/png,image/jpeg,image/webp" hidden></label></div></div>
      <div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Cancel</button><button type="submit" class="vc-btn primary" id="cc-submit">Create community</button></div>
      </form><div class="vc-modal-note">You become the Owner. Invite people with a link, then give trusted members the Admin or Moderator role.</div>`
  });
  card.querySelector('#cc-icon').addEventListener('change', event => { const file = event.target.files?.[0]; const drop = card.querySelector('label[for=cc-icon]'); if (file && drop) drop.querySelector('.vc-avatar').outerHTML = avatar({ name: 'Icon', avatar: URL.createObjectURL(file) }, 'lg'); });
  card.querySelector('#create-community-form').onsubmit = async event => {
    event.preventDefault();
    const submit = card.querySelector('#cc-submit'); submit.disabled = true; submit.textContent = 'Creating…';
    try {
      const iconFile = card.querySelector('#cc-icon').files?.[0], bannerFile = card.querySelector('#cc-banner').files?.[0];
      const icon = iconFile ? await uploadFile(iconFile, 'icon', '') : null;
      const banner = bannerFile ? await uploadBanner(bannerFile) : null;
      const channels = (card.querySelector('#cc-channels').value || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 8).map(name => ({ name }));
      const brand = card.querySelector('#cc-brand').value;
      const out = await api('/communities', { method: 'POST', body: { name: card.querySelector('#cc-name').value.trim(), description: card.querySelector('#cc-desc').value.trim(), visibility: card.querySelector('#cc-visibility').value, brand, iconId: icon?.key || '', bannerId: banner?.key || '', channels } });
      rememberLocalBrand(out.community?.id, brand);
      closeModal(); await refresh(); toast('Community created.'); openCommunity(out.community.id);
      refineCommunityChannelsWithAI(out.community.id);
    } catch (e) { toast(e.message, true); submit.disabled = false; submit.textContent = 'Create community'; }
  };
}
function openGroupChat() {
  if (!state.friends.length) return openModal({ title: 'New group chat', subtitle: 'Add a friend first', html: `<div class="vc-empty"><b>No friends yet</b>A group chat is made from your friends. Find someone on Viora first.</div><div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Close</button><button type="button" class="vc-btn primary" data-act="open-friends" data-tab="add">Find friends</button></div>` });
  const card = openModal({
    title: 'New group chat', subtitle: 'Pick at least one friend. Up to 12 people.',
    html: `<form id="group-form"><div class="vc-field"><label for="group-name">Group name</label><input id="group-name" maxlength="60" placeholder="Study group" required></div>
      <div class="vc-field"><label>Friends</label><div class="vc-inline-list" style="max-height:260px">${state.friends.map(f => `<label><input type="checkbox" name="member" value="${esc(f.id)}">${avatar(f, 'sm')}<span>${esc(f.name)}</span><small class="vc-count" style="margin-left:auto">${esc(statusLabel(f))}</small></label>`).join('')}</div></div>
      <div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Cancel</button><button type="submit" class="vc-btn primary" id="group-submit">Create group</button></div></form>`
  });
  card.querySelector('#group-form').onsubmit = async event => {
    event.preventDefault();
    const memberIds = [...card.querySelectorAll('input[name=member]:checked')].map(x => x.value);
    if (!memberIds.length) return toast('Pick at least one friend.', true);
    const submit = card.querySelector('#group-submit'); submit.disabled = true; submit.textContent = 'Creating…';
    try { const out = await api('/dms', { method: 'POST', body: { memberIds, name: card.querySelector('#group-name').value.trim() } }); closeModal(); await refresh(); openDM(out.conversation.id); toast('Group chat created.'); }
    catch (e) { toast(e.message, true); submit.disabled = false; submit.textContent = 'Create group'; }
  };
}
function openInvite() {
  const c = currentCommunity();
  if (!c) return toast('Open a community first.', true);
  api(`/communities/${enc(c.id)}/invite`, { method: 'POST', body: {} }).then(data => {
    const url = data.url?.startsWith('http') ? data.url : location.origin + (data.url || '/community.html?invite=' + data.code);
    const card = openModal({
      title: 'Invite people to ' + c.name, subtitle: 'Pick anyone on Viora, or share the link.',
      html: `<div class="vc-field"><label for="invite-search">People on Viora</label><input id="invite-search" type="search" placeholder="Search by name or full email" autocomplete="off"></div>
        <div class="vc-list" id="invite-people" style="max-height:300px;overflow:auto"><div class="vc-empty">Loading people…</div></div>
        <div class="vc-field"><label>Invitation link</label><div class="vc-code"><span>${esc(url)}</span><button type="button" class="vc-btn sm" data-act="copy-text" data-text="${esc(url)}">${ic('copy')} Copy</button></div><div class="vc-hint">Works for 7 days and up to 100 people.</div></div>
        <div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Done</button></div>`
    });
    const holder = card.querySelector('#invite-people'), sent = new Set();
    let people = [], hasMore = false, seq = 0, timer = 0, query = '';
    const inside = id => (state.communityDetails?.members || []).some(m => m.id === id);
    const paint = () => {
      holder.innerHTML = people.length ? people.map(u => `<div class="vc-row">${avatar(u, 'sm')}<span class="vc-row-copy"><b>${esc(u.name)}</b><small>${esc(u.bio || 'Viora member')}</small></span>${inside(u.id) ? '<span class="vc-chip">Member</span>' : sent.has(u.id) ? '<span class="vc-chip">Invited</span>' : `<button type="button" class="vc-btn sm primary" data-invite="${esc(u.id)}">Invite</button>`}</div>`).join('') + (hasMore ? '<button type="button" class="vc-btn sm ghost" data-invite-more>Show more</button>' : '')
        : `<div class="vc-empty">${query ? 'No people found.' : 'Nobody else has signed up yet.'}</div>`;
    };
    const load = async (more = false) => {
      const mine = ++seq;
      try {
        const out = await api('/users?q=' + enc(query) + (more ? '&offset=' + people.length : ''));
        if (mine !== seq) return;
        people = more ? [...people, ...(out.users || [])] : out.users || [];
        hasMore = !!out.hasMore;
        paint();
      } catch (e) { if (mine === seq) holder.innerHTML = `<div class="vc-empty">${esc(e.message)}</div>`; }
    };
    card.querySelector('#invite-search').addEventListener('input', event => { clearTimeout(timer); query = event.target.value.trim(); timer = setTimeout(load, 180); });
    holder.addEventListener('click', async event => {
      if (event.target.closest('[data-invite-more]')) return load(true);
      const button = event.target.closest('[data-invite]');
      if (!button) return;
      button.disabled = true;
      try { await api(`/communities/${enc(c.id)}/invite`, { method: 'POST', body: { userId: button.dataset.invite } }); sent.add(button.dataset.invite); paint(); toast('Invitation sent.'); }
      catch (e) { toast(e.message, true); button.disabled = false; }
    });
    load();
  }).catch(e => toast(e.message, true));
}
function openJoinInvite(code) {
  const card = openModal({
    title: 'You have an invitation', subtitle: 'A Viora Community invitation is waiting.',
    html: `<div class="vc-empty" style="border-style:solid"><b>Join this community</b>If you are already a member, this opens it.</div><div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Not now</button><button type="button" class="vc-btn primary" id="accept-invite">Join community</button></div>`
  });
  card.querySelector('#accept-invite').onclick = async event => {
    const button = event.currentTarget; button.disabled = true; button.textContent = 'Joining…';
    try { const data = await api('/invites/join', { method: 'POST', body: { code } }); closeModal(); await refresh(); toast('You joined ' + (data.community?.name || 'the community') + '.'); if (data.community?.id) openCommunity(data.community.id); }
    catch (e) { toast(e.message, true); button.disabled = false; button.textContent = 'Join community'; }
  };
}
async function joinCommunity(id, visibility) {
  if (visibility === 'private') {
      return openModal({ title: 'Private community', subtitle: 'Ask a member for an invitation code.', html: `<form id="join-code-form"><div class="vc-field"><label for="join-code">Invitation code</label><input id="join-code" placeholder="Paste the code" required></div><div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Cancel</button><button type="submit" class="vc-btn primary">Join</button></div></form>` });
  }
  try { const data = await api(`/communities/${enc(id)}/join`, { method: 'POST', body: {} }); await refresh(); toast('Joined ' + (data.community?.name || 'the community') + '.'); openCommunity(id); }
  catch (e) { toast(e.message, true); }
}
async function leaveCommunity() {
  const c = currentCommunity();
  if (!c) return;
  if (c.role === 'owner') return toast('The owner cannot leave. Transfer ownership or delete the community in settings.', true);
  if (!await confirmDialog('Leave ' + c.name, 'You will lose access to its channels and messages until someone invites you again.', 'Leave community')) return;
  try { await api(`/communities/${enc(c.id)}/leave`, { method: 'POST' }); await refresh(); openHome(); toast('You left the community.'); }
  catch (e) { toast(e.message, true); }
}
/* ---------- community and channel settings ---------- */
async function openCommunitySettings() {
  const c = currentCommunity(); if (!c) return toast('Open a community first.', true);
  await loadCommunityDetails(c.id, true);
  const members = state.communityDetails?.members || [];
  const manage = canManage(), owner = c.role === 'owner';
  const card = openModal({
    title: c.name, subtitle: 'Community settings', wide: true,
    html: `<div class="vc-tabs small"><span class="vc-tab on">Overview</span><span class="vc-chip purple">${esc(titleCase(c.role))}</span><span class="vc-chip">${c.memberCount} members</span></div>
      <form id="settings-general"><div class="vc-form-grid"><div class="vc-field"><label for="cs-name">Name</label><input id="cs-name" maxlength="60" value="${esc(c.name)}" ${manage ? '' : 'disabled'}></div>
      <div class="vc-field"><label for="cs-visibility">Who can join</label><select id="cs-visibility" ${manage ? '' : 'disabled'}><option value="public" ${c.visibility === 'public' ? 'selected' : ''}>Public</option><option value="private" ${c.visibility === 'private' ? 'selected' : ''}>Private (invitation only)</option></select></div>
              <div class="vc-field"><label for="cs-brand">Brand theme</label><select id="cs-brand" ${manage ? '' : 'disabled'}>${Object.values(COMMUNITY_BRANDS).map(brand => `<option value="${brand.id}" ${communityBrandId(c) === brand.id ? 'selected' : ''}>${esc(brand.label)}</option>`).join('')}</select><div class="vc-hint">Every channel inherits this palette, type and logo.</div></div>
      <div class="vc-field span2"><label for="cs-desc">Description</label><textarea id="cs-desc" maxlength="300" ${manage ? '' : 'disabled'}>${esc(c.description || '')}</textarea></div>
      ${manage ? `<div class="vc-field span2"><label>Community icon and banner</label><div style="display:flex;gap:8px;flex-wrap:wrap"><label class="vc-btn sm ghost" for="cs-icon">${ic('camera')} New icon<input id="cs-icon" type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden></label><label class="vc-btn sm ghost" for="cs-banner">${ic('camera')} New banner<input id="cs-banner" type="file" accept="image/png,image/jpeg,image/webp" hidden></label></div><div class="vc-hint">Square images work best for icons. New banners are cropped to ${BANNER_LABEL}. Use PNG, JPEG or WebP.</div></div>` : ''}</div>
      <div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Close</button>${manage ? `<button type="submit" class="vc-btn primary" id="cs-save">Save changes</button>` : ''}</div></form>
      <div class="vc-section-head" style="margin-top:18px"><h2 style="font-size:13px">Invite people</h2><button type="button" class="vc-btn sm primary" id="cs-invite">${ic('plus')} Create invite link</button></div><div id="cs-invite-area"></div>
      <div class="vc-section-head" style="margin-top:18px"><h2 style="font-size:13px">Members — ${members.length}</h2>${manage ? `<button type="button" class="vc-btn sm ghost" id="cs-invite-friend">${ic('user')} Invite a friend</button>` : ''}</div><div id="cs-members">${members.map(m => `<div class="vc-member-row" data-uid="${esc(m.id)}">${avatar(m, 'sm')}<div style="min-width:0;flex:1"><b style="font-size:12.5px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.name)}</b><small class="vc-count">${esc(statusLabel(m))}</small></div>${roleChip(m.role)}${manage && m.role !== 'owner' ? `<select data-role-select="${esc(m.id)}" aria-label="Role for ${esc(m.name)}"><option value="member" ${m.role === 'member' ? 'selected' : ''}>Member</option><option value="moderator" ${m.role === 'moderator' ? 'selected' : ''}>Moderator</option>${owner ? `<option value="admin" ${m.role === 'admin' ? 'selected' : ''}>Admin</option>` : ''}</select><button type="button" class="vc-icon" data-remove-member="${esc(m.id)}" aria-label="Remove ${esc(m.name)}" title="Remove member">${ic('close')}</button>` : ''}${owner && m.role === 'admin' ? `<button type="button" class="vc-btn sm ghost" data-transfer="${esc(m.id)}">Make owner</button>` : ''}</div>`).join('')}</div>
      <div class="vc-section-head" style="margin-top:18px"><h2 style="font-size:13px">Danger zone</h2></div><div class="vc-modal-actions" style="justify-content:flex-start">${owner ? `<button type="button" class="vc-btn danger sm" id="cs-delete">${ic('trash')} Delete community</button>` : `<button type="button" class="vc-btn danger sm" id="cs-leave">${ic('logout')} Leave community</button>`}</div><div class="vc-modal-note">${owner ? 'Only you, the owner, can delete this community. Deleting removes it for every member.' : 'A community can be left at any time. Your messages stay in the community.'}</div>`
  });
  const save = card.querySelector('#cs-save');
  if (save) card.querySelector('#settings-general').onsubmit = async event => {
    event.preventDefault(); save.disabled = true; save.textContent = 'Saving…';
    try {
      const icon = card.querySelector('#cs-icon')?.files?.[0], banner = card.querySelector('#cs-banner')?.files?.[0];
      const body = { name: card.querySelector('#cs-name').value.trim(), description: card.querySelector('#cs-desc').value.trim(), visibility: card.querySelector('#cs-visibility').value, brand: card.querySelector('#cs-brand').value };
      if (icon) body.iconId = (await uploadFile(icon, 'icon', '')).key;
      if (banner) body.bannerId = (await uploadBanner(banner)).key;
      await api(`/communities/${enc(c.id)}`, { method: 'PATCH', body });
      rememberLocalBrand(c.id, body.brand);
      closeModal(); await refresh(); if (isChat()) renderChat(); toast('Community updated.');
    } catch (e) { toast(e.message, true); save.disabled = false; save.textContent = 'Save changes'; }
  };
  const inviteBtn = card.querySelector('#cs-invite');
  if (inviteBtn) inviteBtn.onclick = async () => {
    inviteBtn.disabled = true;
    try {
      const data = await api(`/communities/${enc(c.id)}/invite`, { method: 'POST', body: {} });
      const url = data.url?.startsWith('http') ? data.url : location.origin + (data.url || '/community.html?invite=' + data.code);
      card.querySelector('#cs-invite-area').innerHTML = `<div class="vc-code"><span>${esc(url)}</span><button type="button" class="vc-btn sm" data-act="copy-text" data-text="${esc(url)}">${ic('copy')} Copy</button></div>`;
    } catch (e) { toast(e.message, true); }
    inviteBtn.disabled = false;
  };
  const inviteFriend = card.querySelector('#cs-invite-friend');
  if (inviteFriend) inviteFriend.onclick = () => openInvite();
  card.querySelectorAll('[data-role-select]').forEach(select => {
    select.onchange = async () => {
      try { await api(`/communities/${enc(c.id)}/members/${enc(select.dataset.roleSelect)}`, { method: 'PATCH', body: { role: select.value } }); toast('Role updated.'); await loadCommunityDetails(c.id, true); }
      catch (e) { toast(e.message, true); await openCommunitySettings(); }
    };
  });
  card.querySelectorAll('[data-remove-member]').forEach(button => {
    button.onclick = async () => {
      if (!await confirmDialog('Remove member', 'They lose access to this community right away.', 'Remove')) return;
      try { await api(`/communities/${enc(c.id)}/members/${enc(button.dataset.removeMember)}`, { method: 'DELETE' }); toast('Member removed.'); await refresh(); await openCommunitySettings(); }
      catch (e) { toast(e.message, true); }
    };
  });
  card.querySelectorAll('[data-transfer]').forEach(button => {
    button.onclick = async () => {
      if (!await confirmDialog('Transfer ownership', 'You become an Admin and this person becomes the Owner. This cannot be undone by you alone.', 'Transfer ownership')) return;
      try { await api(`/communities/${enc(c.id)}/transfer`, { method: 'POST', body: { userId: button.dataset.transfer } }); closeModal(); await refresh(); toast('Ownership transferred.'); }
      catch (e) { toast(e.message, true); }
    };
  });
  const leave = card.querySelector('#cs-leave'); if (leave) leave.onclick = () => { closeModal(); leaveCommunity(); };
  const del = card.querySelector('#cs-delete');
  if (del) del.onclick = async () => {
    if (!await confirmDialog('Delete ' + c.name, 'Every channel, message and membership will be removed. This cannot be undone.', 'Delete permanently')) return;
    try { await api(`/communities/${enc(c.id)}`, { method: 'DELETE' }); closeModal(); await refresh(); openHome(); toast('Community deleted.'); }
    catch (e) { toast(e.message, true); }
  };
}

function openChannelModal(channel = null) {
  const c = currentCommunity(); if (!c) return;
  if (!canManage()) return toast('Only admins and the owner can manage channels.', true);
  const edit = !!channel;
  const members = (state.communityDetails?.members || state.memberList || []).filter(m => m.id !== state.me?.id && m.role !== 'owner');
  const card = openModal({
    title: edit ? 'Edit #' + channel.name : 'Create a channel', subtitle: edit ? 'Change the name, topic or who can see a private channel.' : 'Text, announcements, or a private room for selected members.',
    html: `<form id="channel-form"><div class="vc-form-grid"><div class="vc-field"><label for="ch-name">Channel name</label><input id="ch-name" maxlength="40" value="${esc(edit ? channel.name : '')}" placeholder="projects" required></div><div class="vc-field"><label for="ch-type">Type</label><select id="ch-type" ${edit ? 'disabled' : ''}><option value="text" ${edit && channel.type === 'text' ? 'selected' : ''}>Text channel</option><option value="announcement" ${edit && channel.type === 'announcement' ? 'selected' : ''}>Announcement channel</option><option value="private" ${edit && channel.type === 'private' ? 'selected' : ''}>Private channel</option></select></div><div class="vc-field span2"><label for="ch-topic">Topic (optional)</label><input id="ch-topic" maxlength="120" value="${esc(edit ? channel.topic || '' : '')}" placeholder="What is this channel for?"></div><div class="vc-field span2"><label>Viora channel style</label><div class="vc-style-preview" id="ch-design-preview"></div><div class="vc-hint">${edit ? 'Change the layout or reset it in Channel design.' : 'Viora reads the channel name and topic and selects the layout automatically. You can change it after creation.'}</div></div><div class="vc-field span2" id="ch-members-field" ${(edit ? channel.type : 'text') === 'private' ? '' : 'hidden'}><label>Members who can see this channel</label><div class="vc-inline-list" style="max-height:200px">${members.map(m => `<label><input type="checkbox" name="ch-member" value="${esc(m.id)}" ${edit && (channel.members || []).includes(m.id) ? 'checked' : ''}>${avatar(m, 'sm')}<span>${esc(m.name)}</span></label>`).join('') || '<div class="vc-side-empty">No other members yet.</div>'}</div></div></div>
      <div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Cancel</button><button type="submit" class="vc-btn primary" id="ch-submit">${edit ? 'Save channel' : 'Create channel'}</button></div></form>
      <div class="vc-hint" style="margin-top:8px">${!edit ? 'Admins and moderators can post in announcement channels. Private channels are visible only to the people you pick, plus admins.' : ''}</div>`
  });
  const typeSelect = card.querySelector('#ch-type'), memberField = card.querySelector('#ch-members-field');
  const updateDesignPreview = () => {
    const box = card.querySelector('#ch-design-preview'); if (!box) return;
    const fake = edit ? channel : { name: card.querySelector('#ch-name').value.trim() || 'new-channel', topic: card.querySelector('#ch-topic').value.trim(), type: typeSelect.value };
    const design = edit ? designOf(channel, c) : resolveChannelDesign(fake, { ...c, brand: communityBrandId(c) });
    box.innerHTML = `<span class="vc-style-preview-icon" style="--preview-accent:${design.accent}">${ic(design.icon)}</span><div><b>${esc(design.label)}</b><small>${esc(design.tagline)}</small></div><span class="vc-chip ${edit ? '' : 'purple'}">${edit ? 'Current' : 'Auto'}</span>`;
  };
  card.querySelector('#ch-name').addEventListener('input', updateDesignPreview);
  card.querySelector('#ch-topic').addEventListener('input', updateDesignPreview);
  if (typeSelect && memberField && !edit) typeSelect.onchange = () => { memberField.hidden = typeSelect.value !== 'private'; updateDesignPreview(); };
  updateDesignPreview();
  card.querySelector('#channel-form').onsubmit = async event => {
    event.preventDefault();
    const submit = card.querySelector('#ch-submit'); submit.disabled = true;
    const body = { name: card.querySelector('#ch-name').value.trim(), topic: card.querySelector('#ch-topic').value.trim() };
    const type = card.querySelector('#ch-type').value;
    if (!edit) body.type = type;
    if ((edit ? channel.type : type) === 'private') body.members = [...card.querySelectorAll('input[name=ch-member]:checked')].map(x => x.value);
    try {
      if (edit) await api(`/communities/${enc(c.id)}/channels/${enc(channel.id)}`, { method: 'PATCH', body });
      else { const out = await api(`/communities/${enc(c.id)}/channels`, { method: 'POST', body }); closeModal(); await refresh(); toast('Channel created.'); if (out.channel?.id) { openChannel(c.id, out.channel.id); refineNewChannelWithAI(c.id, out.channel.id).then(result => { if (result === 'failed') toast('Viora AI could not style the new channel. It keeps the automatic layout.', true); }).catch(() => {}); } return; }
      closeModal(); await refresh(); toast('Channel updated.');
    } catch (e) { toast(e.message, true); submit.disabled = false; }
  };
}
function openChannelMenu() {
  const c = currentCommunity(), ch = currentChannel(); if (!c || !ch) return;
  openModal({ title: '#' + ch.name, subtitle: ch.type === 'private' ? 'Private channel' : ch.type === 'announcement' ? 'Announcement channel' : 'Text channel', html: `<div class="vc-list">
    <button type="button" class="vc-result" data-act="channel-settings"><span class="vc-ico-slot">${ic('edit')}</span><span><b>Edit channel</b><small>Name, topic and private members</small></span></button>
    <button type="button" class="vc-result" data-act="channel-design"><span class="vc-ico-slot">${ic('palette')}</span><span><b>Channel design</b><small>Automatic styling, manual presets and preview</small></span></button>
    <button type="button" class="vc-result" data-act="members"><span class="vc-ico-slot">${ic('users')}</span><span><b>Members</b><small>See who is in the community</small></span></button>
    <button type="button" class="vc-result" data-act="invite"><span class="vc-ico-slot">${ic('plus')}</span><span><b>Invite people</b><small>Make a link or notify a friend</small></span></button>
    <button type="button" class="vc-result" data-act="community-settings"><span class="vc-ico-slot">${ic('gear')}</span><span><b>Community settings</b><small>Roles, members and identity</small></span></button>
    <button type="button" class="vc-result" data-act="channel-delete"><span class="vc-ico-slot" style="color:#fb7185">${ic('trash')}</span><span><b>Delete channel</b><small>Remove this channel for everyone</small></span></button></div>` });
}

/* ---------- channel design editor ---------- */
function openChannelDesign() {
  const c = currentCommunity(), ch = currentChannel();
  if (!c || !ch) return toast('Open a channel first.', true);
  if (!canManage()) return toast('Only admins and the owner can change a channel design.', true);
  bumpDesignRevision(ch.id);
  const ranked = rankChannelDesigns(ch, c);
  const automatic = resolveChannelDesign(ch, { ...c, brand: communityBrandId(c) }, { mode: 'auto', preset: '' });
  const local = localDesign(ch.id);
  const manualPreset = ch.design?.mode === 'manual' && DESIGN_PRESETS[ch.design.preset] ? ch.design.preset : local?.mode === 'manual' && DESIGN_PRESETS[local.preset] ? local.preset : '';
  let mode = manualPreset ? 'manual' : 'auto';
  let preset = manualPreset || automatic.preset;
  let suggestion = 0, suggestedByAI = ch.design?.by === 'ai' || local?.by === 'ai';
  const card = openModal({
    title: 'Channel design', subtitle: 'Viora reads the community and channel, then builds the layout. Preview every change before you save.', wide: true,
    html: `<div class="vc-design-editor">
      <div class="vc-design-editor-options">
        <div class="vc-design-mode-grid" role="group" aria-label="Design mode">
          <button type="button" class="vc-design-mode" data-design-mode="auto"><span>${ic('sparkle')}</span><b>Automatic</b><small>Follow the channel name and topic. New channels are styled as they are created.</small></button>
          <button type="button" class="vc-design-mode" data-design-mode="manual"><span>${ic('palette')}</span><b>Manual</b><small>Keep a design you choose, even if the channel name or topic changes.</small></button>
        </div>
        <div class="vc-design-result" id="design-result"></div>
        <div class="vc-design-section-head"><b>Choose a layout</b><span class="vc-count">Preview only until you save</span></div>
        <div class="vc-design-presets" id="design-presets">${Object.values(DESIGN_PRESETS).map(item => `<button type="button" class="vc-design-preset" data-preset="${item.id}" style="--p-accent:${item.accent};--p-soft:${item.soft}"><span>${ic(item.icon)}</span><b>${esc(item.label)}</b><small>${esc(item.short)}</small></button>`).join('')}</div>
        <div class="vc-design-regenerate"><button type="button" class="vc-btn sm ghost" id="design-regenerate">${ic('regen')} Try another Viora look</button><button type="button" class="vc-btn sm ghost" id="design-ai">${ic('sparkle')} Ask Viora AI</button><span class="vc-hint">Viora ranks the designs that fit this channel. Ask Viora AI to read the community context.</span></div>
      </div>
      <div class="vc-design-editor-preview"><div class="vc-design-section-head"><b>Live preview</b><span class="vc-chip purple">${ic('sparkle')} Not saved yet</span></div><div id="design-preview"></div><div class="vc-modal-note"><b>Nothing else changes.</b> Messages, members, permissions and channel settings stay exactly as they are.</div></div>
    </div>
    <div class="vc-modal-actions"><button type="button" class="vc-btn ghost" id="design-reset">${ic('regen')} Reset to automatic</button><button type="button" class="vc-btn ghost" data-close-modal>Cancel</button><button type="button" class="vc-btn primary" id="design-save">${ic('check')} Save design</button></div>`
  });
  const preview = () => {
    const design = resolveChannelDesign(ch, { ...c, brand: communityBrandId(c) }, { mode, preset: mode === 'manual' ? preset : 'auto' });
    const previewBox = card.querySelector('#design-preview');
    if (previewBox) previewBox.innerHTML = designEditorPreview(design, ch);
    const result = card.querySelector('#design-result');
    if (result) result.innerHTML = mode === 'auto' ? `<span class="vc-design-source auto">${ic('sparkle')} Automatic</span><p>Viora reads <b>#${esc(ch.name)}</b>${ch.topic ? ` and its topic` : ''}. It chose <b>${esc(design.label)}</b>. ${esc(designReason(design, ch))}</p><span class="vc-hint">${design.ranked.slice(0, 3).map(id => esc(DESIGN_PRESETS[id].label)).join(' · ')}</span>` : `<span class="vc-design-source manual">${ic('palette')} Manual</span><p>This channel keeps <b>${esc(DESIGN_PRESETS[preset].label)}</b> until an admin resets it or chooses another layout.</p><span class="vc-hint">Automatic would choose ${esc(automatic.label)}.</span>`;
    card.querySelectorAll('[data-design-mode]').forEach(button => { const on = button.dataset.designMode === mode; button.classList.toggle('on', on); button.setAttribute('aria-pressed', String(on)); });
    card.querySelectorAll('[data-preset]').forEach(button => { const on = mode === 'manual' && button.dataset.preset === preset; button.classList.toggle('on', on); button.setAttribute('aria-pressed', String(on)); });
  };
  card.querySelectorAll('[data-design-mode]').forEach(button => button.onclick = () => { suggestedByAI = false; mode = button.dataset.designMode; if (mode === 'auto') preset = automatic.preset; preview(); });
  card.querySelectorAll('[data-preset]').forEach(button => button.onclick = () => { suggestedByAI = false; mode = 'manual'; preset = button.dataset.preset; preview(); });
  card.querySelector('#design-regenerate').onclick = () => {
    const choices = ranked.map(x => x.id).filter(id => id !== preset);
    if (!choices.length) return toast('Viora has one strong match for this channel.', true);
    preset = choices[suggestion++ % choices.length];
    mode = 'manual'; suggestedByAI = false;
    preview();
  };
  card.querySelector('#design-ai').onclick = async () => {
    const button = card.querySelector('#design-ai');
    if (button.disabled) return;
    button.disabled = true; button.setAttribute('aria-busy', 'true');
    try {
      const out = await api(`/communities/${enc(c.id)}/channels/${enc(ch.id)}/design`, { method: 'POST', body: {} });
      const suggested = out.suggestion?.preset;
      if (!DESIGN_PRESETS[suggested]) throw new Error('Viora AI did not return a design.');
      mode = 'manual'; preset = suggested; suggestedByAI = true; preview();
      toast(out.suggestion.reason ? 'Viora AI: ' + out.suggestion.reason : 'Viora AI suggested a design. Save it to apply.');
    } catch {
      const choices = ranked.map(x => x.id).filter(id => id !== preset);
      if (choices.length) { preset = choices[suggestion++ % choices.length]; mode = 'manual'; suggestedByAI = false; preview(); }
      toast('Viora AI is not available here. Showing another Viora look.', true);
    } finally { button.disabled = false; button.removeAttribute('aria-busy'); }
  };
  card.querySelector('#design-reset').onclick = () => { suggestedByAI = false; mode = 'auto'; preset = automatic.preset; preview(); toast('Preview reset to automatic. Save to apply it.'); };
  card.querySelector('#design-save').onclick = () => saveChannelDesign(mode === 'auto' ? { mode: 'auto', preset: '' } : { mode: 'manual', preset, ...(suggestedByAI ? { by: 'ai' } : {}) });
  preview();
}

function designEditorPreview(design, ch) {
  const sample = design.preset === 'bugs' ? '<span class="vc-bug-status open">Open</span><p>Search results show the wrong date.</p><small>Steps: open Search → type “planner” → check the first result.</small>' : design.preset === 'requests' ? '<div class="vc-preview-vote"><b>▲ 12</b><small>votes</small></div><p>Add a weekly planner view to the dashboard.</p>' : design.preset === 'help' ? '<p>How do I invite a teammate?</p><span class="vc-solved-chip">✓ Solved</span>' : design.preset === 'announcements' ? '<span class="vc-preview-pin">Pinned</span><p>Community update: December</p><small>By the community team · 4 min read</small>' : design.preset === 'showcase' ? '<div class="vc-preview-media">' + ic('camera') + ' Project preview</div><p>A tiny garden planner made with CSS.</p>' : design.preset === 'development' ? '<pre><code>const room = await channel.open();</code></pre><p>New API route is live on staging.</p>' : design.preset === 'off-topic' ? '<p>What is everyone listening to today?</p><small>The relaxed corner · no agenda</small>' : '<p>Welcome to #' + esc(ch.name) + '. Share what you are working on.</p>';
  return `<div class="vc-preview-chat" data-preview="${design.preset}" style="--preview-accent:${design.accent};--preview-soft:${design.soft};--preview-brand:${design.brand.accent}">
    <div class="vc-preview-head"><span>${ic(design.icon)}</span><div><b>#${esc(ch.name)}</b><small>${esc(design.tagline)}</small></div><span class="vc-preview-badge">${esc(design.label)}</span></div>
    <div class="vc-preview-message"><span class="vc-preview-av">${esc(initials(state.me?.name))}</span><div><div class="vc-preview-name">${esc(state.me?.name || 'You')}<time>now</time></div>${sample}</div></div>
    <div class="vc-preview-composer">${esc(design.placeholder)}</div>
  </div>`;
}

async function saveChannelDesign(design) {
  const c = currentCommunity(), ch = currentChannel();
  if (!c || !ch) return;
  const before = ch.design, beforeLocal = localDesign(ch.id);
  const saveBtn = $('#design-save');
  if (saveBtn) { saveBtn.disabled = true; saveBtn.setAttribute('aria-busy', 'true'); }
  try {
    const out = await api(`/communities/${enc(c.id)}/channels/${enc(ch.id)}`, { method: 'PATCH', body: { design } });
    ch.design = design;
    if (design.mode === 'manual') rememberLocalDesign(ch.id, design); else forgetLocalDesign(ch.id);
    if (out.channel) {
      Object.assign(ch, out.channel);
      if (Object.prototype.hasOwnProperty.call(out.channel, 'design')) forgetLocalDesign(ch.id);
    }
    bumpDesignRevision(ch.id);
    closeModal(); state.channelFilter = '';
    renderShell(); renderChat();
    toast(design.mode === 'manual' ? 'Channel design saved.' : 'Channel design set to automatic.');
  } catch (e) {
    ch.design = before;
    if (beforeLocal) rememberLocalDesign(ch.id, beforeLocal); else forgetLocalDesign(ch.id);
    renderShell(); renderChat();
    if (saveBtn) { saveBtn.disabled = false; saveBtn.removeAttribute('aria-busy'); }
    toast(e.message, true);
  }
}

function refreshDesignBar() {
  const ch = currentChannel(), bar = $('#design-bar');
  if (!ch || !bar) return;
  bar.outerHTML = designBarHtml(designOf(ch, currentCommunity()), ch);
}

function designCta(kind) {
  if (kind === 'attach') { const input = $('#file-input'); if (input) input.click(); return; }
  if (kind === 'code') return insertCode();
  const input = $('#composer-input');
  if (!input) return;
  if (currentChannel()?.canPost === false) return toast('Only admins and moderators can post here.', true);
  input.focus(); input.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
}

function insertCode() {
  const input = $('#composer-input');
  if (!input) return;
  if (currentChannel()?.canPost === false) return toast('Only admins and moderators can post here.', true);
  const start = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? input.value.length;
  const fenced = '\n```\n\n```\n';
  input.value = input.value.slice(0, start) + fenced + input.value.slice(end);
  const cursor = start + 5;
  input.selectionStart = input.selectionEnd = cursor;
  state.draft = input.value; autoGrow(input); renderComposerExtras(); input.focus();
}

async function askForChannelDesign(communityId, channelId) {
  let lastError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try { return await api(`/communities/${enc(communityId)}/channels/${enc(channelId)}/design`, { method: 'POST', body: {} }); }
    catch (error) {
      lastError = error;
      if (attempt === 0 && (!error.status || error.status >= 500)) await new Promise(done => setTimeout(done, 900));
      else break;
    }
  }
  throw lastError;
}

async function refineNewChannelWithAI(communityId, channelId, { silent = false } = {}) {
  const target = communityById(communityId);
  if (!state.capabilities.ai || !['owner', 'admin'].includes(target?.role || '')) return 'skipped';
  const initial = (target.channels || []).find(x => x.id === channelId);
  if (!initial || initial.type === 'announcement') return 'skipped';
  const revision = designRevision(channelId), beforeDesign = JSON.stringify(initial.design || null);
  const beforeName = initial.name, beforeTopic = initial.topic || '';
  try {
    const out = await askForChannelDesign(communityId, channelId);
    const preset = out.suggestion?.preset;
    if (!DESIGN_PRESETS[preset]) return 'failed';
    const c = communityById(communityId), ch = c?.channels.find(x => x.id === channelId);
    if (!ch || ch.type === 'announcement') return 'skipped';
    if (designRevision(channelId) !== revision || JSON.stringify(ch.design || null) !== beforeDesign || ch.name !== beforeName || (ch.topic || '') !== beforeTopic) return 'kept';
    if (designOf(ch, c).preset === preset) return 'kept';
    const design = { mode: 'manual', preset, by: 'ai' };
    const saved = await api(`/communities/${enc(communityId)}/channels/${enc(channelId)}`, { method: 'PATCH', body: { design, onlyIfAuto: true } });
    ch.design = saved.channel?.design || design;
    bumpDesignRevision(channelId);
    renderShell();
    if (currentChannel()?.id === channelId) renderChat();
    if (!silent) toast('Viora AI styled the new channel.');
    return 'styled';
  } catch (error) { return error.status === 409 ? 'kept' : 'failed'; }
}

async function refineCommunityChannelsWithAI(communityId) {
  const c = communityById(communityId);
  if (!state.capabilities.ai || !['owner', 'admin'].includes(c?.role || '')) return;
  const channels = (c.channels || []).filter(ch => ch.type !== 'announcement');
  if (!channels.length) return;
  const seq = ++aiStyleSeq;
  state.aiStyleProgress = { communityId, seq, total: channels.length };
  if (state.view.type === 'channel' && state.view.communityId === communityId) renderChat();
  let styled = 0, kept = 0, failed = 0;
  try {
    for (const ch of channels) {
      const result = await refineNewChannelWithAI(communityId, ch.id, { silent: true });
      if (result === 'styled') styled++;
      else if (result === 'kept') kept++;
      else if (result === 'failed') failed++;
    }
  } finally {
    if (state.aiStyleProgress?.seq === seq) {
      state.aiStyleProgress = null;
      if (state.view.type === 'channel' && state.view.communityId === communityId) renderChat();
    }
  }
  if (styled || kept) {
    const done = styled + kept;
    const parts = [`${styled} updated`, `${kept} kept the automatic layout`];
    if (failed) parts.push(`${failed} could not be checked`);
    toast(`Viora AI checked ${done} ${done === 1 ? 'channel' : 'channels'}: ${parts.join(' · ')}.`);
  } else if (failed) {
    toast('Viora AI could not style the new channels. They keep the automatic layouts.', true);
  }
}

async function pinMessage(id) {
  const c = currentCommunity(), ch = currentChannel();
  if (!c || !ch) return;
  if (!canManage()) return toast('Only admins and the owner can pin messages.', true);
  try {
    const out = await api(`/communities/${enc(c.id)}/channels/${enc(ch.id)}`, { method: 'PATCH', body: { pinMessageId: id } });
    if (!out.channel || !Object.prototype.hasOwnProperty.call(out.channel, 'pinned')) return toast('Pinning needs the updated Viora Community service.', true);
    Object.assign(ch, out.channel);
    renderChat(); toast(id ? 'Message pinned to this channel.' : 'Message unpinned.');
  } catch (e) { toast(e.message, true); }
}

function jumpToPinned(id) {
  const node = document.querySelector(`[data-mid="${CSS.escape(id)}"]`);
  if (!node) return toast('That message is not in the loaded page yet.', true);
  node.classList.add('highlight'); node.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  setTimeout(() => node.classList.remove('highlight'), 2400);
}

async function setBugStatus(mid, status) {
  const m = getMessage(mid), scope = scopeOfView();
  if (!m || !scope) return;
  const base = bugStatus(m.content).text;
  try {
    const out = await api(`/messages/${enc(mid)}`, { method: 'PATCH', body: { ...scope, content: ('[' + status + '] ' + base).slice(0, 4000) } });
    const i = state.messages.findIndex(x => x.id === mid); if (i >= 0) state.messages[i] = out.message;
    const ch = currentChannel(); if (ch?.pinned?.id === mid) { ch.pinned.content = out.message.content; refreshPinned(); }
    paintMessages(); toast('Bug status set to ' + status + '.');
  } catch (e) { toast(e.message, true); }
}

async function deleteChannelAction() {
  const c = currentCommunity(), ch = currentChannel(); if (!c || !ch) return;
  if (!await confirmDialog('Delete #' + ch.name, 'The channel and every message in it are removed for everyone. This cannot be undone.', 'Delete channel')) return;
  try { await api(`/communities/${enc(c.id)}/channels/${enc(ch.id)}`, { method: 'DELETE' }); await refresh(); const next = currentCommunity()?.channels[0]; if (next) openChannel(c.id, next.id); else openHome(); toast('Channel deleted.'); }
  catch (e) { toast(e.message, true); }
}
function openDmMenu() {
  const dm = currentDM(); if (!dm) return;
  openModal({ title: dm.name, subtitle: dm.type === 'group' ? 'Group conversation' : 'Direct message', html: `<div class="vc-list"><button type="button" class="vc-result" data-act="toggle-mute"><span class="vc-ico-slot">${ic(dm.muted ? 'belloff' : 'bell')}</span><span><b>${dm.muted ? 'Unmute' : 'Mute'}</b><small>Show or hide the unread count for this chat</small></span></button>${dm.type === 'group' ? `<button type="button" class="vc-result" data-act="add-dm-member"><span class="vc-ico-slot">${ic('plus')}</span><span><b>Add people</b><small>Invite more friends into this group</small></span></button>` : ''}<button type="button" class="vc-result" data-act="members"><span class="vc-ico-slot">${ic('users')}</span><span><b>Members</b><small>See who is in this conversation</small></span></button><button type="button" class="vc-result" data-act="open-friends"><span class="vc-ico-slot">${ic('users')}</span><span><b>Friends</b><small>Manage your friends</small></span></button></div>` });
}
function openAddDmMember() {
  const dm = currentDM(); if (!dm || dm.type !== 'group') return;
  const choices = state.friends.filter(f => !dm.members.some(m => m.id === f.id));
  if (!choices.length) return toast('All your friends are already in this group.', true);
  const card = openModal({ title: 'Add people', subtitle: 'Only friends can join a group chat.', html: `<div class="vc-field"><label>Friends</label><div class="vc-inline-list">${choices.map(f => `<label><input type="checkbox" name="dm-member" value="${esc(f.id)}">${avatar(f, 'sm')}<span>${esc(f.name)}</span></label>`).join('')}</div></div><div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Cancel</button><button type="button" class="vc-btn primary" id="dm-add">Add people</button></div>` });
  card.querySelector('#dm-add').onclick = async () => {
    const ids = [...card.querySelectorAll('input[name=dm-member]:checked')].map(x => x.value);
    if (!ids.length) return toast('Pick at least one friend.', true);
    try { for (const id of ids) await api(`/dms/${enc(dm.id)}/members`, { method: 'POST', body: { userId: id } }); closeModal(); await refresh(); toast('People added.'); }
    catch (e) { toast(e.message, true); }
  };
}
/* ---------- profiles, notifications and settings ---------- */
function openProfile(id) {
  if (id === state.me?.id) return openSettings();
  const user = userById(id) || { id, name: 'Viora user', status: 'offline' };
  const friend = !!friendById(id);
  const incoming = state.requests.incoming.some(u => u.id === id), outgoing = state.requests.outgoing.some(u => u.id === id);
  const card = openModal({
    title: user.name, subtitle: statusLabel(user),
    html: `<div style="display:flex;gap:14px;align-items:center;margin-bottom:14px">${avatar(user, 'xl')}<div><b style="font-size:16px">${esc(user.name)}</b><p class="vc-small vc-muted">${friend ? 'Friend on Viora' : incoming ? 'Sent you a friend request' : outgoing ? 'Friend request pending' : 'Viora member'}</p>${user.bio ? `<p class="vc-small vc-muted" style="margin:4px 0 0;max-width:340px;line-height:1.5">${esc(user.bio)}</p>` : ''}</div></div>
      <div class="vc-list">${friend ? `<button type="button" class="vc-result" id="p-dm"><span class="vc-ico-slot">${ic('chat')}</span><span><b>Send a message</b><small>Open a private conversation</small></span></button>` : incoming ? `<button type="button" class="vc-result" id="p-accept"><span class="vc-ico-slot">${ic('check')}</span><span><b>Accept friend request</b><small>You can then message each other</small></span></button>` : outgoing ? `<div class="vc-modal-note">Your friend request is waiting for an answer.</div>` : `<button type="button" class="vc-result" id="p-add"><span class="vc-ico-slot">${ic('plus')}</span><span><b>Add friend</b><small>Send a friend request</small></span></button>`}
      ${state.communities.length ? `<button type="button" class="vc-result" id="p-invite"><span class="vc-ico-slot">${ic('globe')}</span><span><b>Invite to a community</b><small>Send them an invitation</small></span></button>` : ''}
      ${friend ? `<button type="button" class="vc-result" id="p-remove"><span class="vc-ico-slot" style="color:#fb7185">${ic('trash')}</span><span><b>Remove friend</b><small>Keep the person, end the friendship</small></span></button>` : ''}
      <button type="button" class="vc-result" id="p-block"><span class="vc-ico-slot" style="color:#fb7185">${ic('shield')}</span><span><b>Block user</b><small>No messages, requests or invites</small></span></button></div>`
  });
  card.querySelector('#p-dm')?.addEventListener('click', () => { closeModal(); startDM(id); });
  card.querySelector('#p-accept')?.addEventListener('click', () => { closeModal(); acceptFriend(id); });
  card.querySelector('#p-add')?.addEventListener('click', () => { closeModal(); sendFriendRequest(id); });
  card.querySelector('#p-remove')?.addEventListener('click', () => { closeModal(); removeFriend(id); });
  card.querySelector('#p-block')?.addEventListener('click', () => { closeModal(); blockFriend(id); });
  card.querySelector('#p-invite')?.addEventListener('click', () => { closeModal(); openInviteToFriend(id); });
}
function openFriendMenu(id) {
  const user = friendById(id); if (!user) return;
  openModal({ title: user.name, subtitle: 'Friend actions', html: `<div class="vc-list"><button type="button" class="vc-result" data-act="profile" data-id="${esc(id)}"><span class="vc-ico-slot">${ic('user')}</span><span><b>View profile</b><small>See status and options</small></span></button><button type="button" class="vc-result" data-act="friend-invite" data-id="${esc(id)}"><span class="vc-ico-slot">${ic('globe')}</span><span><b>Invite to a community</b><small>Pick a community you share</small></span></button><button type="button" class="vc-result" data-act="friend-remove" data-id="${esc(id)}"><span class="vc-ico-slot" style="color:#fb7185">${ic('trash')}</span><span><b>Remove friend</b><small>They can send a new request later</small></span></button><button type="button" class="vc-result" data-act="friend-block" data-id="${esc(id)}"><span class="vc-ico-slot" style="color:#fb7185">${ic('shield')}</span><span><b>Block</b><small>Stop all contact</small></span></button></div>` });
}
function openInviteToFriend(userId) {
  if (!state.communities.length) return toast('Join or create a community first.', true);
  const card = openModal({ title: 'Invite to a community', subtitle: 'They get a notification with an invitation link.', html: `<div class="vc-field"><label for="invite-community">Community</label><select id="invite-community">${state.communities.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></div><div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Cancel</button><button type="button" class="vc-btn primary" id="send-community-invite">Send invitation</button></div>` });
  card.querySelector('#send-community-invite').onclick = async event => {
    const button = event.currentTarget; button.disabled = true;
    try { await api(`/communities/${enc(card.querySelector('#invite-community').value)}/invite`, { method: 'POST', body: { userId } }); closeModal(); toast('Invitation sent.'); }
    catch (e) { toast(e.message, true); button.disabled = false; }
  };
}
async function openNotifications() {
  let data = state.notifications;
  try { const fresh = await api('/notifications'); data = { items: fresh.items || [], unread: fresh.unread || 0 }; state.notifications = data; renderBadges(); } catch (e) { /* show what we have */ }
  const icons = { message: 'chat', mention: 'bell', friend_request: 'user', friend_accepted: 'user', community_invite: 'globe', ai: 'sparkle', reminder: 'clock', system: 'info' };
  const prefs = [['messages', 'Messages', 'New messages in channels and direct messages'], ['previews', 'Show message text', 'Notifications include what was written, even on a lock screen'], ['mentions', 'Mentions', 'When someone writes @yourname'], ['friends', 'Friends', 'Requests and accepted requests'], ['invites', 'Community invites', 'Invitations to join a community'], ['ai', 'Viora AI tasks', 'When an AI task finishes'], ['reminders', 'Reminders', 'Your private reminders']];
  const card = openModal({
    title: 'Notifications', subtitle: data.unread ? data.unread + ' unread' : 'All caught up', wide: true,
    html: `<div class="vc-tabs small"><span class="vc-tab on">Recent</span><button type="button" class="vc-tab" data-act="mark-notifs" style="margin-left:auto">Mark all read</button></div>
      <div class="vc-list" style="max-height:300px;overflow:auto">${(data.items || []).length ? data.items.map(n => `<button type="button" class="vc-notif ${n.read ? '' : 'unread'}" data-act="notif" data-id="${esc(n.id)}"><span class="vc-ico-slot">${ic(icons[n.type] || 'info')}</span><span style="min-width:0;flex:1"><b>${esc(n.text)}</b><small>${esc(timeAgo(n.at))}</small></span>${n.read ? '' : '<span class="vc-dot"></span>'}</button>`).join('') : `<div class="vc-empty"><b>No notifications yet</b>Mentions, friend requests and reminders will appear here.</div>`}</div>
      ${pushRow()}
      <div class="vc-section-head" style="margin-top:16px"><h2 style="font-size:13px">What you get notified about</h2></div>
      ${prefs.map(([key, label, hint]) => `<label class="vc-switch"><span>${esc(label)}<small>${esc(hint)}</small></span><input type="checkbox" data-pref="${key}" ${state.settings.notifications?.[key] !== false ? 'checked' : ''}></label>`).join('')}`
  });
  return card;
}
function openSettings() {
  const meProfile = readLocalProfile();
  const prefs = [['messages', 'Messages'], ['previews', 'Show message text'], ['mentions', 'Mentions'], ['friends', 'Friends'], ['invites', 'Community invites'], ['ai', 'Viora AI tasks'], ['reminders', 'Reminders']];
  const card = openModal({
    title: 'Your settings', subtitle: 'Presence, notifications and account',
    html: `<div style="display:flex;gap:12px;align-items:flex-start;margin-bottom:16px">${avatar(state.me, 'lg')}<div><b style="font-size:15px">${esc(state.me?.name || 'You')}</b><p class="vc-small vc-muted">${esc(state.me?.email || '')}</p>${state.me?.bio || meProfile.bio ? `<p class="vc-small vc-muted" style="margin:4px 0 0;max-width:320px;line-height:1.45">${esc(state.me?.bio || meProfile.bio)}</p>` : ''}</div></div>
      <div class="vc-field"><label for="presence-select">Your status</label><select id="presence-select"><option value="online" ${state.me?.status !== 'away' ? 'selected' : ''}>Online — available to talk</option><option value="away" ${state.me?.status === 'away' ? 'selected' : ''}>Away — quiet for now</option></select><div class="vc-hint">Closing Viora shows you as offline. Your friends see the change right away.</div></div>
      <div class="vc-section-head"><h2 style="font-size:13px">Notifications</h2></div>
      ${pushRow()}
      ${prefs.map(([key, label]) => `<label class="vc-switch"><span>${esc(label)}</span><input type="checkbox" data-pref="${key}" ${state.settings.notifications?.[key] !== false ? 'checked' : ''}></label>`).join('')}
      <div class="vc-section-head" style="margin-top:16px"><h2 style="font-size:13px">Account</h2></div>
      <div class="vc-list"><a class="vc-result" href="account.html"><span class="vc-ico-slot">${ic('user')}</span><span><b>Profile and account</b><small>Name, photo, bio and account details</small></span></a><a class="vc-result" href="app.html"><span class="vc-ico-slot">${ic('chat')}</span><span><b>Back to Viora AI</b><small>Chat with the main assistant</small></span></a></div>
      <div class="vc-modal-actions"><button type="button" class="vc-btn ghost" id="sign-out">${ic('logout')} Sign out</button><button type="button" class="vc-btn primary" data-close-modal>Done</button></div>`
  });
  const presence = card.querySelector('#presence-select');
  presence.onchange = async () => {
    try { await api('/settings', { method: 'PATCH', body: { presence: presence.value } }); if (state.me) state.me.status = presence.value; toast('Status updated.'); }
    catch (e) { toast(e.message, true); }
  };
  card.querySelector('#sign-out').onclick = async () => {
    // The next person on this device must not receive this account's notifications. Never block signing out for long.
    await Promise.race([unsubscribeDevice().catch(() => {}), new Promise(done => setTimeout(done, 2000))]);
    try { localStorage.removeItem('viora_session'); } catch {} location.href = 'login.html'; };
  return card;
}
function openCommunityPreview(item) {
  const card = openModal({
    title: item.name, subtitle: item.memberCount + ' members · ' + titleCase(item.visibility),
    html: `<div style="display:flex;gap:14px;align-items:flex-start;margin-bottom:12px">${avatar({ name: item.name, avatar: item.iconUrl }, 'xl')}<p class="vc-small vc-muted" style="line-height:1.6">${esc(item.description || 'A community on Viora.')}</p></div><div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Close</button><button type="button" class="vc-btn primary" id="preview-join">${item.joined ? 'Open community' : item.visibility === 'private' ? 'Enter invitation' : 'Join community'}</button></div>`
  });
  card.querySelector('#preview-join').onclick = async () => {
    if (item.joined) { closeModal(); return openCommunity(item.id); }
    if (item.visibility === 'private') { closeModal(); return openJoinPrivate(item.id); }
    closeModal(); await joinCommunity(item.id, 'public');
  };
}
async function openJoinPrivate(id) {
  const card = openModal({ title: 'Join a private community', subtitle: 'Enter the invitation code from a member.', html: `<form id="private-join-form"><div class="vc-field"><label for="private-code">Invitation code</label><input id="private-code" placeholder="Paste the code" required></div><div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-close-modal>Cancel</button><button type="submit" class="vc-btn primary">Join</button></div></form>` });
  card.querySelector('#private-join-form').onsubmit = async event => {
    event.preventDefault();
    const code = card.querySelector('#private-code').value.trim();
    try { await api(`/communities/${enc(id)}/join`, { method: 'POST', body: { code } }); closeModal(); await refresh(); toast('You joined the community.'); openCommunity(id); }
    catch (e) { toast(e.message, true); }
  };
}

/* ---------- startup ---------- */
function fillIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(el => {
    const name = el.dataset.icon;
    if (name && !el.querySelector('svg')) el.insertAdjacentHTML('afterbegin', ic(name));
    el.removeAttribute('data-icon');
  });
}
function bindChrome() {
  $('#rail-add').onclick = openCreateCommunity;
  $('#rail-discover').onclick = openDiscover;
  $('#rail-home').onclick = openHome;
  $('#rail-friends').onclick = () => openFriends('all');
  $('#rail-notifs').onclick = openNotifications;
  $('#rail-reminders').onclick = openReminders;
  $('#rail-settings').onclick = openSettings;
  $('#side-close').onclick = closeSide;
  $('#open-side').onclick = openSide;
  $('#scrim').onclick = closeSide;
  $('#side-actions').onclick = openSideActions;
  $('#me-settings').onclick = openSettings;
  $('#notif-btn').onclick = openNotifications;
  $('#members-toggle').onclick = toggleMembers;
  $('#members').addEventListener('click', () => {});
  $('#lightbox').addEventListener('click', event => { if (event.target.id === 'lightbox' || event.target.closest('[data-close-lightbox]')) $('#lightbox').hidden = true; });
  document.addEventListener('visibilitychange', () => {
    if (!token) return;
    api('/presence', { method: 'POST', body: { status: document.hidden ? 'away' : 'online' } }).catch(() => {});
    if (!document.hidden) local.tick().catch(() => {});
    if (!document.hidden) markRead();
    if (!document.hidden) calls.refresh();
  });
  addEventListener('resize', () => { if (innerWidth > 1180) $('#app').classList.remove('members-on'); const input = $('#composer-input'); if (input) autoGrow(input); });
}
async function boot() {
  if (!token) { $('#gate').hidden = false; return; }
  $('#gate').hidden = true;
  $('#app').hidden = false;
  fillIcons();
  bindChrome();
  startLive();
  await null; // let the rest of this module load first
  // Ask the browser not to clear this data when the disk runs low.
  navigator.storage?.persist?.().catch(() => {});
  const open = () => {
    const initial = parseHash();
    if (initial.type === 'channel' && communityById(initial.communityId)) openChannel(initial.communityId, initial.channelId);
    else if (initial.type === 'dm' && state.dms.some(d => d.id === initial.dmId)) openDM(initial.dmId);
    else openHome();
  };
  connectStream();
  await refresh({ quiet: false });
  calls.refresh();
  open();
  startPush();
  // A tapped notification points an already open Community at its chat.
  addEventListener('hashchange', () => { if (parseHash().type !== 'home') { open(); calls.refresh(); } });
  // One time: bring over what the server already had. It only reads; nothing is uploaded.
  local.copyFromServer(createCommunityStore({ account })).then(async done => { await refresh(); if (done && state.view.type === 'home') open(); }).catch(() => {});
  local.tick().catch(() => {});
}
boot().catch(error => { console.error('Community failed to start', error); toast('Viora Community could not start. Please refresh the page.', true); });

/* ---------- small helpers ---------- */
const enc = encodeURIComponent;
const initials = name => String(name || 'Viora').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'V';
const palette = ['#7c3aed', '#db2777', '#0891b2', '#ea580c', '#16a34a', '#4f46e5', '#c026d3', '#0284c7'];
const colorOf = value => palette[[...String(value || '')].reduce((n, c) => n + c.charCodeAt(0), 0) % palette.length];
const fmtTime = value => { const d = new Date(value); return isNaN(d) ? '' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
const fmtDate = value => { const d = new Date(value); return isNaN(d) ? '' : d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' }); };
const dayKey = value => { const d = new Date(value); return isNaN(d) ? '' : d.toDateString(); };
const dayLabel = value => { const d = new Date(value); const today = new Date(), yesterday = new Date(Date.now() - 864e5); return d.toDateString() === today.toDateString() ? 'Today' : d.toDateString() === yesterday.toDateString() ? 'Yesterday' : d.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }); };
const fmtSize = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n > 1024 ? Math.round(n / 1024) + ' KB' : (n || 0) + ' B';
const titleCase = value => String(value || '').replace(/^./, c => c.toUpperCase());
const timeAgo = value => { const ms = Date.now() - Date.parse(value); if (!Number.isFinite(ms) || ms < 0) return 'now'; const m = Math.floor(ms / 60e3); if (m < 1) return 'now'; if (m < 60) return m + 'm'; const h = Math.floor(m / 60); if (h < 24) return h + 'h'; const d = Math.floor(h / 24); return d < 7 ? d + 'd' : fmtDate(value); };

function avatar(user, cls = '') {
  const name = user?.name || 'Viora user';
  const inner = user?.avatar ? `<img src="${esc(user.avatar)}" alt="" loading="lazy">` : esc(initials(name));
  return `<span class="vc-avatar ${cls}" style="${user?.avatar ? '' : 'background:linear-gradient(145deg,' + colorOf(name) + ',' + colorOf(name + 'x') + ')'}" title="${esc(name)}">${inner}</span>`;
}
const statusDot = user => `<span class="vc-av-status ${user?.status || 'offline'}"></span>`;
const statusLabel = user => user?.status === 'online' ? 'Online' : user?.status === 'away' ? 'Away' : 'Offline';
const roleChip = role => `<span class="vc-role ${esc(role)}">${esc(titleCase(role))}</span>`;
const iconBtn = (name, act, attrs = '', label = '') => `<button type="button" class="vc-icon" data-act="${act}" ${attrs} aria-label="${esc(label || name)}">${ic(name)}</button>`;

function toast(message, bad = false) {
  const box = $('#toast');
  box.textContent = message;
  box.classList.toggle('bad', bad);
  box.hidden = !message;
  clearTimeout(toast.timer);
  if (message) toast.timer = setTimeout(() => { box.hidden = true; }, bad ? 6000 : 3800);
}

/* Every Community action is answered from this browser's own database. */
const api = (path, options) => local.request(path, options);

/* ---------- generic modal ---------- */
const closePops = () => document.querySelectorAll('.vc-emoji-pop').forEach(x => x.remove());
function closeModal() {
  const root = $('#modal-root');
  const fn = state.modalOnClose;
  state.modalOnClose = null;
  root.replaceChildren();
  if (fn) fn(false);
}
function openModal({ title, subtitle = '', html = '', wide = false, onClose = null }) {
  closeModal(); closePops();
  const quick = $('#quick-results'); if (quick) quick.hidden = true;
  clearTimeout(quickTimer);
  state.modalOnClose = onClose;
  const wrap = document.createElement('div');
  wrap.className = 'vc-modal';
  wrap.innerHTML = `<div class="vc-modal-card ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="vc-modal-head"><div><h2>${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ''}</div><button type="button" class="vc-icon" data-close-modal aria-label="Close">${ic('close')}</button></div>
    <div class="vc-modal-body">${html}</div></div>`;
  wrap.addEventListener('click', event => { if (event.target === wrap || event.target.closest('[data-close-modal]')) closeModal(); });
  $('#modal-root').append(wrap);
  const first = wrap.querySelector('input:not([type=checkbox]):not([type=file]), textarea, select');
  if (first) setTimeout(() => first.focus(), 40);
  return wrap.querySelector('.vc-modal-card');
}
function confirmDialog(title, message, confirmLabel = 'Confirm', danger = true) {
  return new Promise(resolve => {
    let answered = false;
    const card = openModal({
      title,
      html: `<p style="font-size:13.5px;color:var(--vc-muted);line-height:1.6">${esc(message)}</p>
        <div class="vc-modal-actions"><button type="button" class="vc-btn ghost" data-cancel>Cancel</button><button type="button" class="vc-btn ${danger ? 'danger' : 'primary'}" data-confirm>${esc(confirmLabel)}</button></div>`,
      onClose: () => { if (!answered) resolve(false); }
    });
    card.querySelector('[data-cancel]').onclick = () => { answered = true; closeModal(); resolve(false); };
    card.querySelector('[data-confirm]').onclick = () => { answered = true; closeModal(); resolve(true); };
  });
}
function lightbox(url) { $('#lightbox-img').src = url; const save = $('#lightbox-save'); if (save) save.href = url; $('#lightbox').hidden = false; }

/* ---------- data helpers ---------- */
const currentCommunity = () => state.communities.find(c => c.id === state.view.communityId) || null;
const currentChannel = () => currentCommunity()?.channels.find(c => c.id === state.view.channelId) || null;
const currentDM = () => state.dms.find(d => d.id === state.view.dmId) || null;
const isChat = () => state.view.type === 'channel' || state.view.type === 'dm';
const myRole = () => currentCommunity()?.role || '';
const canManage = () => ['owner', 'admin'].includes(myRole());
const canModerate = () => ['owner', 'admin', 'moderator'].includes(myRole());
const communityById = id => state.communities.find(c => c.id === id) || null;
const friendById = id => state.friends.find(f => f.id === id) || null;
const userById = id => friendById(id) || state.memberList.find(m => m.id === id) || state.friendResults.find(u => u.id === id) || state.requests.incoming.find(u => u.id === id) || state.requests.outgoing.find(u => u.id === id) || null;
const totalUnread = () => state.communities.reduce((n, c) => n + (c.channels || []).reduce((m, ch) => m + (ch.unread || 0), 0), 0) + state.dms.reduce((n, d) => n + (d.unread || 0), 0);
const scopeOfView = () => state.view.type === 'channel' ? { scopeType: 'channel', scopeId: state.view.channelId } : state.view.type === 'dm' ? { scopeType: 'dm', scopeId: state.view.dmId } : null;

function applyBootstrap(data) {
  state.me = data.me || state.me;
  const localProfile = readLocalProfile();
  if (state.me) {
    if (localProfile.pictureRemoved) { state.me.avatar = ''; state.me.pictureRemoved = true; }
    else if (localProfile.picture) state.me.avatar = localProfile.picture;
    if (typeof localProfile.bio === 'string') state.me.bio = localProfile.bio;
  }
  state.communities = Array.isArray(data.communities) ? data.communities : [];
  const localDesigns = readLocalMap(DESIGN_KEY), localBrands = readLocalMap(BRAND_KEY);
  let localDesignsChanged = false, localBrandsChanged = false;
  for (const c of state.communities) {
    if (c.brand && localBrands[c.id]) { delete localBrands[c.id]; localBrandsChanged = true; }
    for (const ch of c.channels || []) if (ch.design && localDesigns[ch.id]) { delete localDesigns[ch.id]; localDesignsChanged = true; }
  }
  if (localDesignsChanged) { try { localStorage.setItem(DESIGN_KEY, JSON.stringify(localDesigns)); } catch {} }
  if (localBrandsChanged) { try { localStorage.setItem(BRAND_KEY, JSON.stringify(localBrands)); } catch {} }
  state.dms = Array.isArray(data.dms) ? data.dms : [];
  state.friends = Array.isArray(data.friends) ? data.friends : [];
  state.requests = data.requests || { incoming: [], outgoing: [] };
  state.blocked = data.blocked || [];
  state.notifications = data.notifications || { items: [], unread: 0 };
  state.reminders = data.reminders || [];
  state.discover = data.discover || [];
  state.settings = { ...(state.me?.settings || {}), notifications: { ...(state.me?.settings?.notifications || {}) } };
  state.capabilities = data.capabilities || {};
  if (state.view.type === 'channel') {
    const c = communityById(state.view.communityId);
    const ch = c?.channels.find(x => x.id === state.view.channelId);
    if (!ch) state.view = { type: 'home' };
  }
  if (state.view.type === 'dm' && !currentDM()) state.view = { type: 'home' };
  if (state.me) { $('#me-name').textContent = state.me.name; $('#me-status').textContent = statusLabel(state.me); $('#me-avatar').outerHTML = avatar(state.me, 'sm').replace('class="vc-avatar sm"', 'class="vc-avatar sm" id="me-avatar"'); }
  renderBadges();
}

let refreshSeq = 0;
async function refresh({ quiet = true } = {}) {
  const seq = ++refreshSeq;
  try {
    const data = await api('/bootstrap');
    if (seq !== refreshSeq) return data;
    applyBootstrap(data);
    if (state.view.type === 'channel') await loadCommunityDetails(state.view.communityId, true);
    renderShell();
    if (isChat()) { paintMessages(); updateComposerState(); } else renderView();
    return data;
  } catch (e) {
    if (!quiet) toast(e.message, true);
    return null;
  }
}

function scheduleRefresh(ms = 1200) {
  clearTimeout(state.refreshTimer);
  state.refreshTimer = setTimeout(() => refresh(), ms);
}

/* ---------- shell rendering ---------- */
function renderBadges() {
  const count = (state.notifications.unread || 0) + (state.requests.incoming || []).length;
  const dot = $('#notif-dot'), rail = $('#rail-badge');
  if (dot) dot.hidden = count < 1;
  if (rail) { rail.hidden = count < 1; rail.textContent = count > 9 ? '9+' : String(count); }
}
function renderRail() {
  const list = $('#rail-list');
  if (!list) return;
  list.innerHTML = state.communities.map(c => {
    const unread = (c.channels || []).reduce((n, ch) => n + (ch.unread || 0), 0);
    const active = state.view.type === 'channel' && state.view.communityId === c.id;
    const face = c.iconUrl ? `<img src="${esc(c.iconUrl)}" alt="">` : esc(initials(c.name));
    return `<button type="button" class="vc-rail-item ${active ? 'on' : ''}" data-act="open-community" data-id="${esc(c.id)}" title="${esc(c.name)}" aria-label="${esc(c.name)}">${face}${unread ? `<span class="vc-badge">${unread > 9 ? '9+' : unread}</span>` : ''}</button>`;
  }).join('');
  $('#rail-home').classList.toggle('on', ['home', 'friends', 'discover', 'reminders'].includes(state.view.type));
  $('#rail-friends').classList.toggle('on', state.view.type === 'friends');
  $('#rail-reminders').classList.toggle('on', state.view.type === 'reminders');
}
function renderShell() {
  renderRail(); renderTop(); renderMembers(); renderSidebar(); renderBadges();
}

function renderTop() {
  const title = $('#view-title'), sub = $('#view-sub');
  if (state.view.type === 'channel') {
    const c = currentCommunity(), ch = currentChannel();
    title.textContent = ch ? '#' + ch.name : 'Channel';
    sub.textContent = c ? c.name + (ch?.type === 'private' ? ' · private channel' : ch?.type === 'announcement' ? ' · announcements' : '') : '';
  } else if (state.view.type === 'dm') {
    const dm = currentDM();
    title.textContent = dm?.name || 'Conversation';
    sub.textContent = dm ? (dm.type === 'group' ? dm.members.length + ' people' : statusLabel(dm.members.find(m => m.id !== state.me?.id))) : '';
  } else {
    const labels = { home: ['Home', 'Your workspace at a glance'], friends: ['Friends', 'People you know on Viora'], discover: ['Discover', 'Find a community to join'], reminders: ['Reminders', 'Private reminders from Viora AI'] };
    const pair = labels[state.view.type] || labels.home;
    title.textContent = pair[0]; sub.textContent = pair[1];
  }
  $('#members-toggle')?.classList.toggle('on', state.view.type === 'channel');
  document.title = title.textContent + ' — Viora Community';
}

function renderSidebar() {
  const scroll = $('#side-scroll'), title = $('#side-title');
  if (!scroll) return;
  if (state.view.type === 'channel') {
    const c = currentCommunity();
    if (!c) { scroll.innerHTML = ''; return; }
    title.textContent = c.name;
    const group = (label, type) => {
      const list = c.channels.filter(ch => ch.type === type);
      if (!list.length) return '';
      return `<div class="vc-side-section">${esc(label)}${canManage() && type === 'text' ? `<button type="button" data-act="new-channel" aria-label="Create channel">${ic('plus')}</button>` : ''}</div>` + list.map(ch => `<button type="button" class="vc-chan ${state.view.channelId === ch.id ? 'on' : ''}" data-act="open-channel" data-id="${esc(ch.id)}">
        <span class="vc-ico-slot">${ic(ch.type === 'announcement' ? DESIGN_PRESETS.announcements.icon : ch.type === 'private' ? 'lock' : 'hash')}</span>
        <span class="vc-chan-name">${esc(ch.name)}</span>${ch.unread ? `<span class="vc-badge">${ch.unread > 9 ? '9+' : ch.unread}</span>` : ''}
      </button>`).join('');
    };
    scroll.innerHTML = group('Text channels', 'text') + group('Announcements', 'announcement') + group('Private channels', 'private') +
      `<div class="vc-side-cta"><button type="button" class="vc-btn sm ghost" style="flex:1" data-act="invite">${ic('plus')} Invite</button>${canManage() ? `<button type="button" class="vc-btn sm ghost" data-act="community-settings" aria-label="Community settings">${ic('gear')}</button>` : ''}</div>
      <div class="vc-side-section">${esc(c.name)}</div>
      <div class="vc-mini">
        <button type="button" data-act="open-friends">${ic('users')} Friends${state.requests.incoming.length ? `<span class="vc-badge" style="margin-left:auto">${state.requests.incoming.length}</span>` : ''}</button>
        <button type="button" data-act="open-saved">${ic('bookmark')} Saved messages</button>
        <button type="button" data-act="open-reminders">${ic('clock')} Reminders${state.reminders.length ? `<span class="vc-chip purple" style="margin-left:auto">${state.reminders.length}</span>` : ''}</button>
        ${myRole() === 'owner' ? `<button type="button" data-act="community-settings">${ic('gear')} Manage community</button>` : `<button type="button" data-act="leave-community">${ic('logout')} Leave community</button>`}
      </div>
      ${state.communities.filter(x => x.id !== c.id).length ? `<div class="vc-side-section">Other communities</div><div class="vc-mini">${state.communities.filter(x => x.id !== c.id).map(x => `<button type="button" data-act="open-community" data-id="${esc(x.id)}">${avatar({ name: x.name, avatar: x.iconUrl }, 'sm')}${esc(x.name)}</button>`).join('')}</div>` : ''}`;
    return;
  }
  if (state.view.type === 'dm') {
    const dm = currentDM();
    title.textContent = dm?.name || 'Conversation';
    scroll.innerHTML = (dm ? `<div class="vc-side-section">Conversation</div>
      <div class="vc-list">${dm.members.map(m => `<button type="button" class="vc-member" data-act="profile" data-id="${esc(m.id)}"><span class="vc-av-wrap">${avatar(m, 'sm')}${statusDot(m)}</span><span class="vc-member-copy"><b>${esc(m.name)}</b><small>${esc(statusLabel(m))}${m.id === state.me?.id ? ' · you' : ''}</small></span></button>`).join('')}</div>
      ${dm.type === 'group' ? `<div class="vc-side-cta"><button type="button" class="vc-btn sm ghost" style="flex:1" data-act="add-dm-member">${ic('plus')} Add people</button></div>` : ''}
      <div class="vc-side-section">Recent conversations</div>${dmList(state.dms.filter(x => x.id !== dm.id))}` : '');
    return;
  }
  title.textContent = 'Viora Community';
  const unreadChannels = state.communities.flatMap(c => (c.channels || []).filter(ch => ch.unread > 0).map(ch => ({ c, ch }))).sort((a, b) => b.ch.unread - a.ch.unread).slice(0, 5);
  scroll.innerHTML = `<div class="vc-side-section">Messages<button type="button" data-act="open-friends" data-tab="all" aria-label="New message">${ic('plus')}</button></div>
    ${state.dms.length ? dmList(state.dms) : `<div class="vc-side-empty">No conversations yet. Say hello to a friend.</div>`}
    ${unreadChannels.length ? `<div class="vc-side-section">Needs a reply<button type="button" data-act="read-all" class="vc-read-all">Mark all read</button></div><div class="vc-list">${unreadChannels.map(({ c, ch }) => `<button type="button" class="vc-chan" data-act="open-channel" data-community="${esc(c.id)}" data-id="${esc(ch.id)}" title="${esc(c.name)}"><span class="vc-ico-slot">${ic(designOf(ch, c).icon)}</span><span class="vc-chan-name">#${esc(ch.name)}</span><span class="vc-badge">${ch.unread > 9 ? '9+' : ch.unread}</span></button>`).join('')}</div>` : ''}
    <div class="vc-side-section">Communities<button type="button" data-act="create-community" aria-label="Create community">${ic('plus')}</button></div>
    ${state.communities.length ? state.communities.map(c => `<button type="button" class="vc-dm" data-act="open-community" data-id="${esc(c.id)}">${avatar({ name: c.name, avatar: c.iconUrl }, 'sm')}<span class="vc-dm-copy"><b>${esc(c.name)}</b><small>${c.memberCount} member${c.memberCount === 1 ? '' : 's'}</small></span></button>`).join('') : `<div class="vc-side-empty">Create a community or join one.</div>`}
    <div class="vc-mini">
      <button type="button" data-act="jump-to">${ic('search')} Jump to…<kbd class="vc-kbd">Ctrl K</kbd></button>
      <button type="button" data-act="open-saved">${ic('bookmark')} Saved messages</button>
      <button type="button" data-act="open-discover">${ic('globe')} Discover communities</button>
      <button type="button" data-act="open-friends">${ic('users')} Friends${state.requests.incoming.length ? `<span class="vc-badge" style="margin-left:auto">${state.requests.incoming.length}</span>` : ''}</button>
      <button type="button" data-act="open-reminders">${ic('clock')} Reminders${state.reminders.length ? `<span class="vc-chip purple" style="margin-left:auto">${state.reminders.length}</span>` : ''}</button>
    </div>`;
}
function dmList(list) {
  return list.map(d => `<button type="button" class="vc-dm ${state.view.type === 'dm' && state.view.dmId === d.id ? 'on' : ''}" data-act="open-dm" data-id="${esc(d.id)}">${avatar({ name: d.name, avatar: d.avatar }, 'sm')}<span class="vc-dm-copy"><b>${esc(d.name)}</b><small>${esc(d.last ? (d.last.ai ? 'Viora AI: ' : d.last.author ? d.last.author + ': ' : '') + d.last.content : 'No messages yet')}</small></span>${d.unread ? `<span class="vc-badge">${d.unread > 9 ? '9+' : d.unread}</span>` : ''}</button>`).join('');
}

/* The panel covers the chat on phones and tablets, so it needs its own way out. */
function closeMembers() {
  const app = $('#app');
  if (innerWidth > 1180) app.classList.add('members-off');
  else app.classList.remove('members-on');
}
function renderMembers() {
  paintMembers();
  const panel = $('#members');
  if (panel?.firstElementChild) panel.insertAdjacentHTML('afterbegin', `<button type="button" class="vc-icon vc-members-close" data-act="members-close" aria-label="Close members" title="Close">${ic('close')}</button>`);
}
function paintMembers() {
  const panel = $('#members');
  if (!panel) return;
  if (state.view.type === 'channel') {
    const c = currentCommunity();
    if (!c) { panel.innerHTML = ''; return; }
    const members = [...(state.communityDetails?.members || state.memberList || [])];
    const row = m => `<button type="button" class="vc-member" data-act="profile" data-id="${esc(m.id)}"><span class="vc-av-wrap">${avatar(m, 'sm')}${statusDot(m)}</span><span class="vc-member-copy"><b>${esc(m.name)}</b><small>${esc(statusLabel(m))}</small></span>${roleChip(m.role)}</button>`;
    const group = (label, list) => list.length ? `<h4>${label} — ${list.length}</h4>${list.map(row).join('')}` : '';
    const offline = m => !m.status || m.status === 'offline';
    panel.innerHTML = `${group('Online', members.filter(m => !offline(m)))}${group('Offline', members.filter(offline))}${members.length ? '' : `<div class="vc-side-empty">Members load with the community.</div>`}
      ${canManage() ? `<div class="vc-member-actions"><button type="button" class="vc-btn sm ghost" data-act="invite">${ic('plus')} Invite people</button><button type="button" class="vc-btn sm ghost" data-act="community-settings">${ic('gear')} Manage community</button></div>` : ''}`;
    return;
  }
  if (state.view.type === 'dm') {
    const dm = currentDM();
    panel.innerHTML = dm ? `<h4>Members — ${dm.members.length}</h4>${dm.members.map(m => `<button type="button" class="vc-member" data-act="profile" data-id="${esc(m.id)}"><span class="vc-av-wrap">${avatar(m, 'sm')}${statusDot(m)}</span><span class="vc-member-copy"><b>${esc(m.name)}</b><small>${esc(statusLabel(m))}</small></span></button>`).join('')}${dm.type === 'group' ? `<div class="vc-member-actions"><button type="button" class="vc-btn sm ghost" data-act="add-dm-member">${ic('plus')} Add people</button></div>` : ''}` : '';
    return;
  }
  const online = state.friends.filter(f => f.status !== 'offline');
  panel.innerHTML = `<h4>Friends — ${state.friends.length}</h4>${state.friends.slice(0, 25).map(f => `<button type="button" class="vc-member" data-act="profile" data-id="${esc(f.id)}"><span class="vc-av-wrap">${avatar(f, 'sm')}${statusDot(f)}</span><span class="vc-member-copy"><b>${esc(f.name)}</b><small>${esc(statusLabel(f))}</small></span></button>`).join('') || `<div class="vc-side-empty">Add friends to see them here.</div>`}
    <div class="vc-member-actions"><button type="button" class="vc-btn sm ghost" data-act="open-friends">${ic('users')} All friends</button></div>${online.length ? '' : ''}`;
}

/* ---------- main view ---------- */
function renderView() {
  const view = $('#view');
  if (!view) return;
  if (state.view.type === 'channel' || state.view.type === 'dm') { renderChat(); return; }
  if (state.view.type === 'friends') {
    const box = $('#friend-search');
    const typing = box && document.activeElement === box ? { value: box.value, at: box.selectionStart } : null;
    view.innerHTML = renderFriends();
    const next = $('#friend-search');
    if (typing && next) { next.value = typing.value; next.focus(); next.setSelectionRange(typing.at, typing.at); }
    return;
  }
  if (state.view.type === 'discover') { view.innerHTML = renderDiscover(); return; }
  if (state.view.type === 'reminders') { view.innerHTML = renderReminders(); return; }
  view.innerHTML = renderHome();
}
function renderHome() {
  const name = (state.me?.name || '').split(/\s+/)[0] || 'there';
  const hour = new Date().getHours();
  const part = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const online = state.friends.filter(f => f.status === 'online');
  const recent = state.dms.slice(0, 5);
  const reminders = state.reminders.slice(0, 4);
  const unread = totalUnread();
  const channelCount = state.communities.reduce((n, c) => n + (c.channels || []).length, 0);
  const firstCommunity = state.communities.find(c => c.channels.length);
  const firstChannel = firstCommunity ? (firstCommunity.channels.find(ch => ch.type === 'text') || firstCommunity.channels[0]) : null;
  const date = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  const status = unread
    ? `${unread} unread message${unread === 1 ? '' : 's'} and ${state.reminders.length} reminder${state.reminders.length === 1 ? '' : 's'} are waiting.`
    : 'Everything is clear. Start a conversation or bring your team into a new space.';
  /* What is waiting, busiest first, one tap from the channel. */
  const waiting = state.communities.flatMap(c => (c.channels || []).filter(ch => ch.unread > 0).map(ch => ({ c, ch }))).sort((x, y) => y.ch.unread - x.ch.unread).slice(0, 6);
  const catchUp = waiting.length ? `<article class="vc-card ws-panel ws-catchup">
      <div class="vc-card-head"><h3>${ic('bell')} Catch up</h3><button type="button" class="vc-link" data-act="read-all">Mark all read</button></div>
      <div class="ws-list">${waiting.map(({ c, ch }) => `<button type="button" class="ws-item" data-act="open-channel" data-community="${esc(c.id)}" data-id="${esc(ch.id)}"><span class="ws-item-ico">${ic(designOf(ch, c).icon)}</span><span class="ws-item-copy"><b>#${esc(ch.name)}</b><small>${esc(c.name)}</small></span><span class="vc-badge">${ch.unread > 9 ? '9+' : ch.unread}</span></button>`).join('')}</div>
    </article>` : '';
  return `<section class="vc-page ws-home">
    <header class="ws-hero">
      <div class="ws-hero-copy">
        <span class="ws-eyebrow"><span class="ws-live"></span>Viora workspace · ${esc(date)}</span>
        <h1>Good ${part},&nbsp;<em>${esc(name)}</em>.</h1>
        <p>${esc(status)}</p>
        <div class="ws-hero-actions"><button type="button" class="vc-btn primary" data-act="create-community">${ic('plus')} Create community</button><button type="button" class="vc-btn ghost" data-act="open-discover">${ic('globe')} Discover</button></div>
      </div>
      <div class="ws-hero-art" aria-hidden="true"><span class="ws-ring"></span><span class="ws-ring r2"></span><span class="ws-orb"><img src="${VIORA_MARK}" alt=""></span></div>
      <div class="ws-statusbar">
        <span><span class="ws-live"></span><b>${online.length}</b> teammate${online.length === 1 ? '' : 's'} online</span>
        <span>${ic('layers')}<b>${channelCount}</b> channel${channelCount === 1 ? '' : 's'}</span>
        <span>${ic('bell')}<b>${unread}</b> unread</span>
        <span>${ic('sparkle')}${state.capabilities.ai ? 'Viora AI is ready in every channel' : 'Viora AI is limited right now'}</span>
      </div>
    </header>
    ${catchUp}
    <div class="ws-columns">
      <div class="ws-col-main">
        <article class="vc-card ws-panel">
          <div class="vc-card-head"><h3>${ic('chat')} Recent conversations</h3><button type="button" class="vc-link" data-act="open-friends" data-tab="all">New message</button></div>
          ${recent.length ? `<div class="ws-list">${recent.map(d => `<button type="button" class="ws-item" data-act="open-dm" data-id="${esc(d.id)}">${avatar({ name: d.name, avatar: d.avatar }, 'sm')}<span class="ws-item-copy"><b>${esc(d.name)}</b><small>${esc(d.last ? (d.last.ai ? 'Viora AI: ' : d.last.author ? d.last.author + ': ' : '') + d.last.content : 'No messages yet')}</small></span>${d.unread ? `<span class="vc-badge">${d.unread > 9 ? '9+' : d.unread}</span>` : `<time class="vc-count">${d.last ? esc(timeAgo(d.last.at)) : ''}</time>`}</button>`).join('')}</div>` : `<div class="ws-empty"><b>No conversations yet</b>Add a friend, then send them a message.<button type="button" class="vc-btn sm primary" data-act="open-friends" data-tab="add">${ic('users')} Find friends</button></div>`}
        </article>
        <article class="vc-card ws-panel">
          <div class="vc-card-head"><h3>${ic('layers')} Your communities</h3><button type="button" class="vc-link" data-act="create-community">New community</button></div>
          ${state.communities.length ? `<div class="ws-comm-grid">${state.communities.slice(0, 6).map(c => { const n = (c.channels || []).reduce((sum, ch) => sum + (ch.unread || 0), 0); return `<button type="button" class="ws-comm" data-act="open-community" data-id="${esc(c.id)}">${avatar({ name: c.name, avatar: c.iconUrl }, 'lg')}<span class="ws-comm-copy"><b>${esc(c.name)}</b><small>${c.memberCount} member${c.memberCount === 1 ? '' : 's'}</small><span class="ws-comm-chips"><span class="vc-chip">${(c.channels || []).length} channel${(c.channels || []).length === 1 ? '' : 's'}</span><span class="vc-chip">${esc(titleCase(c.role))}</span></span></span>${n ? `<span class="vc-badge">${n > 9 ? '9+' : n}</span>` : ''}</button>`; }).join('')}</div>` : `<div class="ws-setup"><div class="ws-step"><span class="ws-step-n">1</span><span><b>Create your community</b><small>Name it, add a banner and pick the first channels.</small></span></div><div class="ws-step"><span class="ws-step-n">2</span><span><b>Invite your people</b><small>Share one invite code with your team or friends.</small></span></div><div class="ws-step"><span class="ws-step-n">3</span><span><b>Ask Viora for help</b><small>Type @Viora in a channel for plans, checklists and reminders.</small></span></div><button type="button" class="vc-btn primary" data-act="create-community">${ic('plus')} Create your first community</button></div>`}
        </article>
      </div>
      <aside class="ws-col-side">
        <article class="vc-card ws-panel ws-viora">
          <div class="ws-viora-head"><img src="${VIORA_MARK}" alt=""><b>Viora assistant</b>${state.capabilities.ai ? `<span class="vc-chip ok">Ready</span>` : `<span class="vc-chip warn">Limited</span>`}</div>
          <p>Type <b>@Viora</b> in any channel or direct message. It reads only when you mention it, keeps reminders private, and asks before it sends anything.</p>
          <div class="ws-viora-chips"><button type="button" data-act="ask-viora" data-community="${esc(firstCommunity?.id || '')}" data-text="@Viora Plan a short team meeting for tomorrow. Suggest a time and add an agenda.">Plan a meeting</button><button type="button" data-act="ask-viora" data-community="${esc(firstCommunity?.id || '')}" data-text="@Viora Build a checklist for our next launch and assign owners.">Build a checklist</button><button type="button" data-act="ask-viora" data-community="${esc(firstCommunity?.id || '')}" data-text="@Viora Research our market and summarise the main trends with sources.">Research a topic</button><button type="button" data-act="ask-viora" data-community="${esc(firstCommunity?.id || '')}" data-text="@Viora Write a short weekly update from our recent channel messages.">Write an update</button></div>
          ${firstCommunity ? `<button type="button" class="vc-btn primary" data-act="ask-viora" data-community="${esc(firstCommunity.id)}" data-text="@Viora ">${ic('sparkle')} Ask in #${esc(firstChannel?.name || 'general')}</button>` : `<button type="button" class="vc-btn primary" data-act="create-community">${ic('plus')} Create a community to start</button>`}
        </article>
        <article class="vc-card ws-panel">
          <div class="vc-card-head"><h3>${ic('clock')} Today</h3><button type="button" class="vc-link" data-act="open-reminders">All reminders</button></div>
          ${reminders.length ? `<div class="ws-list">${reminders.map(r => `<div class="ws-item ws-reminder"><span class="ws-item-ico">${ic('clock')}</span><span class="ws-item-copy"><b>${esc(r.text)}</b><small>${esc(new Date(r.dueAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}${r.firedAt ? ' · sent' : ''}</small></span><button type="button" class="vc-btn sm ghost" data-act="done-reminder" data-id="${esc(r.id)}">Done</button></div>`).join('')}</div>` : `<div class="ws-empty"><b>Nothing due</b>Ask Viora in a channel: <b>@Viora Remind me tomorrow to …</b><button type="button" class="vc-btn sm ghost" data-act="reminder-help">${ic('plus')} Make a reminder</button></div>`}
        </article>
        <article class="vc-card ws-panel">
          <div class="vc-card-head"><h3>${ic('users')} Teammates</h3>${online.length ? `<span class="vc-chip ok">${online.length} online</span>` : ''}</div>
          ${state.friends.length ? `<div class="ws-list">${state.friends.slice(0, 4).map(f => `<div class="ws-item"><span class="vc-av-wrap">${avatar(f, 'sm')}${statusDot(f)}</span><span class="ws-item-copy"><b>${esc(f.name)}</b><small>${esc(statusLabel(f))}</small></span><button type="button" class="vc-btn sm ghost" data-act="friend-dm" data-id="${esc(f.id)}">Message</button></div>`).join('')}</div><div class="vc-member-actions"><button type="button" class="vc-btn sm ghost" data-act="open-friends">${ic('users')} All friends</button></div>` : `<div class="ws-empty"><b>No teammates yet</b>Add people you work with to message them directly.<button type="button" class="vc-btn sm primary" data-act="open-friends" data-tab="add">${ic('search')} Find people</button></div>`}
        </article>
      </aside>
    </div>
  </section>`;
}

function renderFriends() {
  const tabs = [['all', 'All', state.friends.length], ['online', 'Online', state.friends.filter(f => f.status === 'online').length], ['pending', 'Pending', state.requests.incoming.length + state.requests.outgoing.length], ['add', 'Add friend', 0], ['blocked', 'Blocked', state.blocked.length]];
  const list = state.friendTab === 'pending' ? `
    <div class="vc-search-head">Incoming requests</div>${state.requests.incoming.length ? state.requests.incoming.map(u => `<div class="vc-row">${avatar(u, 'sm')}<span class="vc-row-copy"><b>${esc(u.name)}</b><small>Wants to be friends</small></span><button type="button" class="vc-btn sm primary" data-act="accept-request" data-id="${esc(u.id)}">Accept</button><button type="button" class="vc-btn sm ghost" data-act="decline-request" data-id="${esc(u.id)}">Decline</button></div>`).join('') : `<div class="vc-empty"><b>Nothing waiting</b>New requests will appear here.</div>`}
    <div class="vc-search-head" style="margin-top:14px">Sent requests</div>${state.requests.outgoing.length ? state.requests.outgoing.map(u => `<div class="vc-row">${avatar(u, 'sm')}<span class="vc-row-copy"><b>${esc(u.name)}</b><small>Waiting for an answer</small></span><span class="vc-chip">Pending</span></div>`).join('') : `<div class="vc-empty">You have not sent a request that is waiting.</div>`}`
    : state.friendTab === 'blocked' ? (state.blocked.length ? `<div class="vc-list">${state.blocked.map(id => `<div class="vc-row">${avatar({ name: 'Blocked user' })}<span class="vc-row-copy"><b>Blocked user</b><small>${esc(id.slice(0, 12))}…</small></span><button type="button" class="vc-btn sm ghost" data-act="unblock" data-id="${esc(id)}">Unblock</button></div>`).join('')}</div>` : `<div class="vc-empty"><b>No blocked users</b>People you block cannot message you or send requests.</div>`)
    : state.friendTab === 'add' ? `<form class="vc-field" id="friend-search-form" style="grid-template-columns:1fr auto;display:flex;gap:8px;align-items:center"><input id="friend-search" type="search" placeholder="Search by name or full email" value="${esc(state.friendQuery || '')}" aria-label="Search Viora users"><button class="vc-btn primary" type="submit">Search</button></form><div id="friend-results">${renderFriendResults()}</div>`
    : `<div class="vc-list">${state.friends.filter(f => state.friendTab !== 'online' || f.status === 'online').map(f => `<div class="vc-row"><span style="position:relative">${avatar(f, 'sm')}${statusDot(f)}</span><span class="vc-row-copy"><b>${esc(f.name)}</b><small>${esc(statusLabel(f))}</small></span>
      <div class="vc-row-actions"><button type="button" class="vc-btn sm ghost" data-act="friend-dm" data-id="${esc(f.id)}">Message</button><button type="button" class="vc-icon" data-act="friend-menu" data-id="${esc(f.id)}" aria-label="Friend actions">${ic('more')}</button></div></div>`).join('') || `<div class="vc-empty"><b>${state.friendTab === 'online' ? 'Nobody is online' : 'No friends yet'}</b>Search for people you know, or invite someone from a community.</div>`}</div>${state.friendTab === 'all' && state.savedFriends.length ? `<div class="vc-search-head" style="margin-top:14px">Saved in this browser</div><p class="vc-small vc-muted">The server did not return these friends.</p><div class="vc-list">${state.savedFriends.map(f => `<div class="vc-row">${avatar(f, 'sm')}<span class="vc-row-copy"><b>${esc(f.name)}</b><small>Saved copy</small></span><div class="vc-row-actions"><button type="button" class="vc-btn sm ghost" data-act="saved-friend-add" data-id="${esc(f.id)}">Add again</button><button type="button" class="vc-btn sm ghost" data-act="saved-friend-remove" data-id="${esc(f.id)}">Remove</button></div></div>`).join('')}</div>` : ''}`;
  return `<section class="vc-page"><div class="vc-hero" style="padding:22px"><div><span class="vc-chip purple">${ic('users')} Friends</span><h1>People you know</h1><p>Send requests, see who is around and start a private conversation.</p></div><div class="vc-hero-actions"><button type="button" class="vc-btn" data-act="group-chat">${ic('plus')} New group chat</button><button type="button" class="vc-btn ghost" data-act="friend-tab" data-tab="add">${ic('search')} Add friend</button></div></div>
    <div class="vc-tabs">${tabs.map(([id, label, n]) => `<button type="button" class="vc-tab ${state.friendTab === id ? 'on' : ''}" data-act="friend-tab" data-tab="${id}">${label}${n ? ` <span class="vc-count">${n}</span>` : ''}</button>`).join('')}</div>
    <div class="vc-grid"><div class="vc-card">${list}</div><div class="vc-card"><div class="vc-card-head"><h3>Friends on Viora</h3></div><p class="vc-small vc-muted" style="line-height:1.6">Only friends can start a direct message with you. You can block anyone, and a blocked person cannot message you or send a new request.</p><div class="vc-member-actions"><button type="button" class="vc-btn sm ghost" data-act="open-discover">${ic('globe')} Find communities</button><button type="button" class="vc-btn sm ghost" data-act="open-reminders">${ic('clock')} Reminders</button></div></div></div>
  </section>`;
}
function renderFriendResults() {
  if (!state.friendResults.length && state.friendSearching) return `<div class="vc-empty">Loading people…</div>`;
  if (!state.friendResults.length) return `<div class="vc-empty">${state.friendQuery ? `No people found for “${esc(state.friendQuery)}”.` : 'Nobody else has signed up yet.'}</div>`;
  // Friend status comes from what the page knows now, so buttons change as soon as you act.
  const has = (list, id) => list.some(x => x.id === id);
  const people = state.friendResults.map(u => ({ ...u, friend: has(state.friends, u.id), incoming: has(state.requests.incoming, u.id), outgoing: has(state.requests.outgoing, u.id) }));
  const count = `<p class="vc-small vc-muted">${state.friendQuery ? 'Matches' : 'Everyone on Viora'} — ${state.friendTotal || people.length}</p>`;
  const more = state.friendMore ? `<button type="button" class="vc-btn sm ghost" data-act="more-people">Show more</button>` : '';
  return count + `<div class="vc-list">${people.map(u => `<div class="vc-row"><span style="position:relative">${avatar(u, 'sm')}${statusDot(u)}</span><span class="vc-row-copy"><b>${esc(u.name)}</b><small>${esc(u.bio || statusLabel(u))}${u.friend ? ' · friend' : u.incoming ? ' · sent you a request' : u.outgoing ? ' · request sent' : ''}</small></span>
    ${u.friend ? `<button type="button" class="vc-btn sm ghost" data-act="friend-dm" data-id="${esc(u.id)}">Message</button>` : u.incoming ? `<button type="button" class="vc-btn sm primary" data-act="accept-request" data-id="${esc(u.id)}">Accept</button>` : u.outgoing ? `<span class="vc-chip">Pending</span>` : `<button type="button" class="vc-btn sm primary" data-act="add-friend" data-id="${esc(u.id)}">Add friend</button>`}
    <button type="button" class="vc-icon" data-act="profile" data-id="${esc(u.id)}" aria-label="View profile">${ic('more')}</button></div>`).join('')}</div>` + more;
}

function renderDiscover() {
  const list = state.discover;
  return `<section class="vc-page"><div class="vc-hero" style="padding:22px"><div><span class="vc-chip purple">${ic('globe')} Discover</span><h1>Find your people</h1><p>Public communities are open to join. A private one needs an invitation code from a member.</p></div><div class="vc-hero-actions"><button type="button" class="vc-btn primary" data-act="create-community">${ic('plus')} Create community</button><button type="button" class="vc-btn ghost" data-act="open-home">${ic('home')} Home</button></div></div>
    <form id="discover-form" class="vc-field" style="display:flex;gap:8px;align-items:center;margin-bottom:16px"><input id="discover-q" type="search" placeholder="Search public communities" value="${esc(state.discoverQuery || '')}" aria-label="Search public communities"><button type="submit" class="vc-btn primary">${ic('search')} Search</button></form>
    <div class="vc-grid wide">${list.length ? list.map(c => `<article class="vc-card"><div class="vc-community-card">${avatar({ name: c.name, avatar: c.iconUrl }, 'lg')}<div style="min-width:0;flex:1"><b>${esc(c.name)}</b><p>${esc(c.description || 'A community on Viora.')}</p><div class="vc-card-actions"><span class="vc-count">${c.memberCount} member${c.memberCount === 1 ? '' : 's'}</span><span class="vc-chip ${c.visibility === 'private' ? 'warn' : 'ok'}">${c.visibility === 'private' ? 'Private' : 'Public'}</span>${c.joined ? `<button type="button" class="vc-btn sm" data-act="open-community" data-id="${esc(c.id)}">Open</button>` : `<button type="button" class="vc-btn sm primary" data-act="join-community" data-id="${esc(c.id)}" data-visibility="${esc(c.visibility)}">Join</button>`}</div></div></div></article>`).join('') : `<div class="vc-empty" style="grid-column:1/-1"><b>No public communities found</b>Try a different search, create your own, or join with an invitation code.</div>`}</div>
    ${state.capabilities.ai ? `<div class="vc-card" style="margin-top:16px;display:flex;gap:12px;align-items:flex-start"><span class="vc-chip purple">${ic('sparkle')} Viora AI</span><p class="vc-small vc-muted" style="line-height:1.6">Every community can use Viora inside its channels. Type <b>@Viora</b> to make a checklist, plan a meeting, research a topic or set a private reminder.</p></div>` : ''}
  </section>`;
}

function renderReminders() {
  return `<section class="vc-page"><div class="vc-hero" style="padding:22px"><div><span class="vc-chip purple">${ic('clock')} Private</span><h1>Reminders</h1><p>Only you can see these. Viora sends the reminder here and in a private notification.</p></div><div class="vc-hero-actions"><button type="button" class="vc-btn primary" data-act="reminder-help">${ic('plus')} Make a reminder</button></div></div>
    <div class="vc-card">${state.reminders.length ? `<div class="vc-list">${state.reminders.map(r => `<div class="vc-row"><span class="vc-ico-slot" style="width:34px;height:34px;border-radius:10px;background:var(--vc-raised);color:var(--vc-accent-2);display:grid;place-items:center">${ic('clock')}</span><span class="vc-row-copy"><b>${esc(r.text)}</b><small>${esc(new Date(r.dueAt).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}${r.firedAt ? ' · sent' : ''}</small></span><button type="button" class="vc-btn sm ghost" data-act="done-reminder" data-id="${esc(r.id)}">Done</button></div>`).join('')}</div>` : `<div class="vc-empty"><b>No reminders waiting</b>Inside a channel or direct message, type <b>@Viora Remind me tomorrow to …</b></div>`}</div>
  </section>`;
}

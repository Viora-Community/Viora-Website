/* Local API fixture for visual checks of the per-channel design system.
   Run: node tests/community-design-mock-server.mjs
   It follows the real response shapes in viora-auth/community.js and keeps all state in memory. */
import http from 'node:http';

const now = () => new Date().toISOString();
const author = (id, name) => ({ id, name, avatar: '' });
const msg = (id, scopeId, name, content, extra = {}) => ({
  id, scopeType: 'channel', scopeId, author: author(name.toLowerCase().replace(/\s+/g, ''), name),
  content, createdAt: now(), reactions: {}, attachments: [], ai: false, ...extra
});
const me = { id: 'me', name: 'Alice Stone', email: 'alice@example.com', avatar: '', status: 'online', settings: { notifications: {} } };
const community = {
  id: 'c1', name: 'Viora AI Community', description: 'Build useful things with Viora AI and share what you learn.', visibility: 'public', role: 'owner', memberCount: 4, brand: 'viora', iconUrl: '', bannerUrl: '', createdAt: now(),
  channels: [
    { id: 'ch-general', name: 'general', type: 'text', topic: 'Say hello', members: [], unread: 0, canPost: true, canManage: true, design: null, pinned: null },
    { id: 'ch-ann', name: 'announcements', type: 'announcement', topic: 'Community news', members: [], unread: 0, canPost: true, canManage: true, design: null, pinned: { id: 'm-ann', author: 'Alice Stone', content: 'Community update: December. Our new channel designs are live.', at: now(), pinnedAt: now() } },
    { id: 'ch-bugs', name: 'bug-reports', type: 'text', topic: 'Crash reports and broken things', members: [], unread: 0, canPost: true, canManage: true, design: null, pinned: { id: 'm-bug1', author: 'Bob Reed', content: '[Open] The export button crashes on Safari', at: now(), pinnedAt: now() } },
    { id: 'ch-ideas', name: 'ideas', type: 'text', topic: 'What should we build next?', members: [], unread: 0, canPost: true, canManage: true, design: { mode: 'manual', preset: 'requests' }, pinned: null },
    { id: 'ch-help', name: 'help', type: 'text', topic: 'Questions and answers', members: [], unread: 0, canPost: true, canManage: true, design: null, pinned: null },
    { id: 'ch-dev', name: 'development', type: 'text', topic: 'API notes and build logs', members: [], unread: 0, canPost: true, canManage: true, design: null, pinned: null },
    { id: 'ch-show', name: 'show-and-tell', type: 'text', topic: 'Share your projects', members: [], unread: 0, canPost: true, canManage: true, design: null, pinned: null },
    { id: 'ch-off', name: 'off-topic', type: 'text', topic: 'The lounge', members: [], unread: 0, canPost: true, canManage: true, design: null, pinned: null }
  ]
};
const messages = {
  'ch-general': [msg('m-g1', 'ch-general', 'Bob Reed', 'Welcome to the community. The new channel layouts are live.'), msg('m-g2', 'ch-general', 'Carol Diaz', 'The bug channel looks much easier to scan now.')],
  'ch-ann': [msg('m-ann', 'ch-ann', 'Alice Stone', 'Community update: December. Our new channel designs are live.')],
  'ch-bugs': [
    msg('m-bug1', 'ch-bugs', 'Bob Reed', '[Open] The export button crashes on Safari', { reactions: { '👍': ['carol'] } }),
    msg('m-bug2', 'ch-bugs', 'Carol Diaz', '[Investigating] Login loops on mobile after the update'),
    msg('m-bug3', 'ch-bugs', 'Bob Reed', '[Fixed] Search results show the wrong date', { reactions: { '✅': ['bob'] } }),
    msg('m-bug4', 'ch-bugs', 'Viora AI', 'I can help triage these reports. Add steps and the expected result.', { ai: true })
  ],
  'ch-ideas': [
    msg('m-idea1', 'ch-ideas', 'Carol Diaz', 'Add a weekly planner view to the dashboard.', { reactions: { '👍': ['bob', 'carol'] } }),
    msg('m-idea2', 'ch-ideas', 'Bob Reed', 'Let us export a community report as a PDF.')
  ],
  'ch-help': [
    msg('m-help1', 'ch-help', 'Bob Reed', 'How do I invite a teammate?', { reactions: { '✅': ['carol'] } }),
    msg('m-help2', 'ch-help', 'Carol Diaz', 'How do I change my display name?')
  ],
  'ch-dev': [msg('m-dev1', 'ch-dev', 'Bob Reed', 'The new API route is live on staging.\n\n```js\nconst room = await channel.open();\n```')],
  'ch-show': [msg('m-show1', 'ch-show', 'Carol Diaz', 'A tiny garden planner made with CSS.', { attachments: [{ id: 'a1', name: 'garden.svg', contentType: 'image/svg+xml', size: 1200, url: '/assets/community-icon.svg' }] })],
  'ch-off': [msg('m-off1', 'ch-off', 'Bob Reed', 'What is everyone listening to today?')]
};
const details = () => ({
  community,
  members: [me, { id: 'bob', name: 'Bob Reed', avatar: '', status: 'online', role: 'moderator' }, { id: 'carol', name: 'Carol Diaz', avatar: '', status: 'away', role: 'member' }],
  invites: [], permissions: { manage: true, owner: true }
});
const cors = {
  'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS'
};
const send = (res, body, status = 200) => { res.writeHead(status, { ...cors, 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
const readBody = req => new Promise(resolve => { let data = ''; req.on('data', chunk => { data += chunk; }); req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } }); });
const allMessages = () => Object.values(messages).flat();

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname.replace('/api/community', '');
  if (path === '/bootstrap') return send(res, {
    me, communities: [community], dms: [], friends: [], requests: { incoming: [], outgoing: [] }, blocked: [],
    notifications: { items: [], unread: 0 }, reminders: [], discover: [], capabilities: { ai: true, research: true, email: false, realtime: true }
  });
  if (path === '/communities/c1' && req.method === 'GET') return send(res, details());
  if (path === '/communities/c1' && req.method === 'PATCH') {
    const body = await readBody(req);
    if (body.name) community.name = body.name;
    if (body.description !== undefined) community.description = body.description;
    if (['public', 'private'].includes(body.visibility)) community.visibility = body.visibility;
    if (body.brand) community.brand = body.brand;
    return send(res, { community });
  }
  if (path === '/stream-ticket' || path === '/presence' || path === '/settings' || path.endsWith('/read') || path.endsWith('/typing')) return send(res, path === '/stream-ticket' ? { ticket: 'test-ticket', expiresIn: 60 } : { ok: true });
  const list = path.match(/^\/channels\/([^/]+)\/messages$/);
  if (list && req.method === 'GET') return send(res, { messages: messages[list[1]] || [], channel: community.channels.find(x => x.id === list[1]), hasMore: false });
  if (list && req.method === 'POST') {
    const body = await readBody(req);
    const message = msg('m-new-' + Date.now(), list[1], 'Alice Stone', body.content || '', { reactions: {} });
    (messages[list[1]] = messages[list[1]] || []).push(message);
    return send(res, { message }, 201);
  }
  const react = path.match(/^\/messages\/([^/]+)\/reactions$/);
  if (react && req.method === 'POST') {
    const body = await readBody(req);
    const message = allMessages().find(m => m.id === react[1]);
    if (message) {
      const ids = message.reactions[body.emoji] || [];
      message.reactions[body.emoji] = ids.includes('me') ? ids.filter(id => id !== 'me') : [...ids, 'me'];
    }
    return send(res, { message });
  }
  const edit = path.match(/^\/messages\/([^/]+)$/);
  if (edit && req.method === 'PATCH') {
    const body = await readBody(req);
    const message = allMessages().find(m => m.id === edit[1]);
    if (message) { message.content = body.content; message.editedAt = now(); }
    return send(res, { message });
  }
  const designSuggest = path.match(/^\/communities\/c1\/channels\/([^/]+)\/design$/);
  if (designSuggest && req.method === 'POST') {
    const channel = community.channels.find(x => x.id === designSuggest[1]);
    const name = (channel?.name || '').toLowerCase();
    const preset = /idea|feature|feedback|request|vote/.test(name) ? 'requests' : /bug|issue|crash/.test(name) ? 'bugs' : /help|question|support/.test(name) ? 'help' : /dev|code|api/.test(name) ? 'development' : /announce|news|release/.test(name) ? 'announcements' : 'showcase';
    return send(res, { suggestion: { preset, reason: 'Viora AI read the channel purpose and the community context.', source: 'ai' } });
  }
  const channelPatch = path.match(/^\/communities\/c1\/channels\/([^/]+)$/);
  if (channelPatch && req.method === 'PATCH') {
    const body = await readBody(req);
    const channel = community.channels.find(x => x.id === channelPatch[1]);
    if (body.onlyIfAuto && channel.design && channel.design.mode !== 'auto') return send(res, { error: 'The channel design changed. Viora AI did not overwrite it.' }, 409);
    if (body.design !== undefined) channel.design = body.design;
    if (body.pinMessageId !== undefined) {
      if (!body.pinMessageId) channel.pinned = null;
      else {
        const message = (messages[channel.id] || []).find(m => m.id === body.pinMessageId);
        if (message) channel.pinned = { id: message.id, author: message.author.name, content: message.content, at: message.createdAt, pinnedAt: now() };
      }
    }
    if (body.name) channel.name = body.name;
    if (body.topic !== undefined) channel.topic = body.topic;
    return send(res, { channel });
  }
  if (path === '/communities/c1/channels' && req.method === 'POST') {
    const body = await readBody(req);
    const channel = { id: 'ch-new-' + Date.now(), name: body.name || 'new-channel', type: body.type || 'text', topic: body.topic || '', members: [], unread: 0, canPost: true, canManage: true, design: null, pinned: null };
    community.channels.push(channel); messages[channel.id] = [];
    return send(res, { channel }, 201);
  }
  if (path === '/reset') {
    return send(res, { ok: true });
  }
  return send(res, { ok: true });
});
server.listen(3013, '127.0.0.1', () => console.log('Design mock API on 3013'));

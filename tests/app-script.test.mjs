import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('the app inline module parses before the chat UI can initialize', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  const start = html.indexOf('<script type="module">');
  const end = html.indexOf('</script>', start);
  assert.notEqual(start, -1, 'app.html must include its chat module');
  assert.notEqual(end, -1, 'the chat module must be closed');

  // Browser-only imports precede the IIFE. Compile without executing browser code.
  const body = html.slice(start + '<script type="module">'.length, end);
  const iife = body.indexOf('(() => {');
  assert.notEqual(iife, -1, 'the chat module must initialize its app IIFE');
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  assert.doesNotThrow(() => new AsyncFunction(body.slice(iife)));
});

test('the test app inline module parses too', async () => {
  const html = await readFile(new URL('../test/app/index.html', import.meta.url), 'utf8');
  const start = html.indexOf('<script type="module">');
  const end = html.indexOf('</script>', start);
  assert.notEqual(start, -1, 'test/app/index.html must include its chat module');
  assert.notEqual(end, -1, 'the test chat module must be closed');
  const body = html.slice(start + '<script type="module">'.length, end);
  const iife = body.indexOf('(() => {');
  assert.notEqual(iife, -1, 'the test chat module must initialize its app IIFE');
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  assert.doesNotThrow(() => new AsyncFunction(body.slice(iife)));
});

test('composer shows detected website favicons and the plus menu omits page attachment', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /id="link-preview"/);
  assert.match(html, /updateLinkPreview\(t\.value\)/);
  assert.match(html, /Src\.iconHtml\(\{ url \}, 16\)/);
  const addMenu = html.slice(html.indexOf('id="attach-sheet"'), html.indexOf('</section>', html.indexOf('id="attach-sheet"')));
  assert.doesNotMatch(addMenu, /Add a web page|attach-link/);
});

test('planner commands use the authenticated Planner service', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /function isPlannerChatRequest\(text\)/);
  assert.match(html, /if \(!selectedHumanizer && isPlannerChatRequest\(text\)\)/);
  assert.match(html, /\/api\/planner\/assistant/);
  assert.match(html, /\/api\/planner\/assistant\/confirm/);
});

test('login offers Google (which verifies the email) and email + password', async () => {
  const html = await readFile(new URL('../login.html', import.meta.url), 'utf8');
  const auth = await readFile(new URL('../assets/app.js', import.meta.url), 'utf8');
  assert.match(html, /id="auth-email"[^>]*type="email"[^>]*required/);
  assert.match(html, /Sign in with Google, or with your email and password/);
  assert.match(auth, /googleUrl\(mode, termsAccepted = false\)/);
  assert.match(auth, /Auth\.googleUrl\(mode\(\), consent\.checked\)/);
});

test('Pro Search exposes real Quick and Deep modes and streams server activity into progress', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /id="research-mode"[^>]*aria-label="Research depth"/);
  assert.match(html, /<option value="quick">Quick Search<\/option><option value="deep">Deep Research<\/option>/);
  assert.match(html, /researchMode: a === 'search' \? researchDepth : 'quick'/);
  assert.match(html, /researchRequestId: web2 \? researchRequestId : undefined/);
  assert.match(html, /API \+ '\/api\/progress\?id='/);
  assert.match(html, /m\.research\.queryCount/);
  assert.match(html, /m\.research\.outcome === 'sources_retrieved'/);
  assert.match(html, /Web search failed: '\s*\+\s*String\(m\.research\.error/);
  assert.match(html, /m\.research\.sourceAnalysisStatus = outcome === 'done' \? 'completed' : 'incomplete'/);
  assert.match(html, /if \(Array\.isArray\(e\.viora_sources\)\)/);
  assert.match(html, /AI provider did not complete the answer/);
  // Research is also refused when the message names an app, because that request is handled by the app tool loop.
  assert.match(html, /const canResearch = !humanizerOnly && !appMention && web && !!A\[eff\]\.web/);
  assert.match(html, /webEnabled: web2/);
  assert.match(html, /const web2 = !humanizerOnly && !!\(A\[a\]\.web && web\)/);
  assert.match(html, /const verifyAnswer = useWeb \|\| eff === 'search'/);
});

test('research report copy includes source status and evidence limits', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /function researchReport\(c, index\)/);
  assert.match(html, /Page retrieved/);
  assert.match(html, /Search snippet only/);
  assert.match(html, /Claim support was not independently verified/);
  assert.match(html, /Sources provided for analysis/);
  assert.match(html, /Search queries: '\s*\+\s*m\.research\.queries\.join/);
});

test('server quality notes are shown under the answer and are escaped', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /else if \(j\.viora_notes\) \{ m\.note = \[m\.note, \.\.\.\(j\.viora_notes\.notes \|\| \[\]\)\.slice\(0, 3\)\.map\(String\)\]/);
  assert.match(html, /esc\(note\)/);
  assert.match(html, /else if \(j\.viora_quality\)/);
});

test('conversation titles use the completed first exchange through a non-blocking fast AI path', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /fallbackTitle\(text/);
  assert.match(html, /if \(shouldGenerateTitle\(c\)\) void generateConversationTitle\(c\);/);
  assert.doesNotMatch(html, /await generateConversationTitle\(c\)/);
  const send = html.slice(html.indexOf('async function send(text)'), html.indexOf('async function generateConversationTitle(c)'));
  assert.ok(send.indexOf('T.finish(tr, outcome)') < send.indexOf('void generateConversationTitle(c)'));
  assert.match(html, /max_tokens: 48, temperature: 0\.2/);
  assert.match(html, /finishTitleGeneration\(c, raw, fallback\)/);
  assert.match(html, /titleGenerationStarted = true/);
  assert.match(html, /const titleMessages = \[\{ role: 'user', content: starter \}, \...\(replyText \?/);
});

test('chat history supports manual names, persistence, switching, and title search', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /data-rename=/);
  assert.match(html, /renameConversation\(c, value\)/);
  assert.match(html, /\.sh-chat\[data-id\]/);
  assert.match(html, /const titleMatch = String\(x\.title \|\| ''\)\.toLowerCase\(\)\.includes\(filter\)/);
});

test('a streamed reply cannot repaint a different conversation after switching chats', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  const send = html.slice(html.indexOf('async function send(text)'), html.indexOf('async function generateConversationTitle(c)'));
  assert.match(send, /paint = \(\) => \{ if \(chat\(\) !== c\) return;/);
});

test('message editing has a cancel state and replaces only the selected latest turn', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /data-edit-user=/);
  assert.match(html, /historyBeforeEditedTurn\(c\.messages, edited\.index\)/);
  assert.match(html, /id="edit-banner"[^>]*hidden/);
  assert.match(html, /#edit-cancel'\)\.onclick/);
});

test('response copy does not intercept code-block copy buttons and has a clipboard fallback', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /e\.target\.closest\('\.msg-act\[data-copy\]'\)/);
  assert.match(html, /async function copyText\(text\)/);
  assert.match(html, /document\.execCommand\('copy'\)/);
});

test('writing requests render the actual response in a document with functional actions', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  const writing = await readFile(new URL('../assets/x/writing.js', import.meta.url), 'utf8');
  assert.match(html, /import \{ isWritingRequest, writingPresentation, writingWordCount, WRITING_GUIDANCE \}/);
  assert.match(html, /writing: writingIntent/);
  assert.match(html, /context\.instructions = \[context\.instructions, WRITING_GUIDANCE\]/);
  assert.match(html, /writingPresentation\(m\.content \|\| ''\)/);
  assert.match(html, /writingWordCount\(m\.content \|\| ''\)/);
  assert.match(html, /data-writing-copy=/);
  assert.match(html, /copyText\(writingCopyText\(message\)\)/);
  assert.match(html, /## Sources consulted/);
  assert.match(html, /data-writing-select=/);
  assert.match(html, /range\.selectNodeContents\(target\)/);
  assert.match(html, /data-writing-submit=/);
  assert.match(html, /Please revise the writing draft above/);
  assert.match(html, /data-regen/);
  assert.match(html, /data-regen[^`]*ic\('regen'\)/);
  assert.doesNotMatch(html, /data-regen[^`]*ic\('undo'\)/);
  assert.match(writing, /export function isWritingRequest/);
  assert.match(html, /assets\/x\/writing\.css/);
});

test('web-search indicator follows server search progress and keeps real sources visible', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /if \(step === 'understand'\) \{\s*m\.searching = false/);
  assert.match(html, /step === 'search'\) \{\s*m\.searching = true/);
  assert.match(html, /m\.searching \? '<div class="web-searching" role="status">Searching the web…<\/div>'/);
  assert.match(html, /Sources consulted/);
  assert.match(html, /Src\.sourcesBlock\(safeSrcs/);
});

test('You & Memory has a profile, search, filters and safe item actions', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  for (const id of ['mdlg', 'm-title', 'u-name', 'u-about', 'm-on', 'm-auto', 'm-q', 'm-clear', 'm-filters', 'mlist', 'm-new', 'm-add', 'm-status']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  for (const kind of ['all', 'preference', 'fact', 'project', 'context']) assert.match(html, new RegExp(`data-mf="${kind}"`));
  for (const action of ['data-mp', 'data-me', 'data-md', 'data-ms', 'data-mc']) assert.ok(html.includes(action), action);
  assert.match(html, /assets\/x\/memory\.css/);
  assert.match(html, /upsertMemory\(D\.memory/);
  assert.match(html, /filterMemories\(D\.memory/);
  assert.match(html, /memoryKind\(m\)/);
  assert.match(html, /rememberPersonalDetails\(text, D\.autoMem, c\.pid\)/);
  assert.match(html, /normalizeMemories\(D\.memory\)/);
  assert.match(html, /upsertMemory\(D\.memory, \{ t, pid: c\.pid \|\| null, at: Date\.now\(\) \}\)/);
  assert.match(html, /function memSave\(\)/);
  assert.match(html, /if \(changed && !memSave\(\)\)/);
  assert.match(html, /memoryScope\(fact, pid\)/);
  assert.match(html, /function memNameHint\(\)/);
  assert.match(html, /memNameHint\(\); memAvatar\(\); render\(\)/);
  assert.match(html, /function memFocus\(/);
  assert.match(html, /box\.value = value; box\.focus\(\)/);
  assert.match(html, /memFocus\('#m-status \[data-undo\]'\)/);
  assert.match(html, /id="m-new"[^>]*aria-label="Add a memory"/);
  assert.doesNotMatch(html, /<label class="mem-search"/);
});

test('replies get Viora-written follow-ups and the new-chat screen uses five-hour starters', async () => {
  const html = await readFile(new URL('../app.html', import.meta.url), 'utf8');
  assert.match(html, /requestFollowUps\(c, m\)/, 'a finished reply asks for follow-ups');
  assert.match(html, /Array\.isArray\(m\.fu\)/, 'the chips come from the model-written list, not from generic rules');
  assert.doesNotMatch(html, /suggestFollowUps\(/, 'the generic rule-based follow-ups are no longer shown');
  assert.match(html, /setInterval\(\(\) => \{ void refreshStarters\(true\); \}, STARTER_TTL_MS\)/, 'the starters are refreshed every five hours');
  assert.match(html, /suggestion-tag/, 'a trending starter is labelled');
});

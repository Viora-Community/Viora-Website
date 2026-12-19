# Viora architecture

This document describes the code in the two repositories as it is now. Every claim below comes from a file in
`Viora-Website` (static frontend) or `Viora-auth` (Node server). Related docs: [API reference](./API.md),
[Testing](./TESTING.md).

## 1. What runs where

| Part | Where | What it does |
| --- | --- | --- |
| Static site | `Viora-Website`, no build step | HTML, CSS and ES modules. The chat page is the single file `app.html` (about 2,600 lines including its inline module). |
| Chat / auth API | `Viora-auth`, `server.js` (about 2,900 lines) plus modules | Google and password sign-in, `/api/chat` proxy, research jobs, Planner, plugins, Motion, credits, admin. |
| Account and app storage | Backblaze B2 through the S3 API (`b2.js`) | One private bucket, JSON objects (namespaces in section 9). |
| AI providers | NVIDIA NIM (`NVIDIA_API_URL`, default `https://integrate.api.nvidia.com/v1`), Groq for voice, Tavily/Brave/RSS for search | Called only from the server. No provider key reaches the browser. |

The frontend hard-codes the API base in each page as
`const API = 'https://viora-auth-website.onrender.com'` (for example `app.html` line 921, `research.js` line 1). A
different backend needs that constant changed, or a page-local override.

## 2. Pages and files

| Area | Files | Notes |
| --- | --- | --- |
| Chat | `app.html` | Assistant picker, chat list, composer, attachments, Humanizer panel, settings, voice, planner shortcuts. All logic is one inline `<script type="module">`. |
| Test copy | `test/index.html`, `test/new-look.css` | Byte-for-byte copy of `app.html` plus four head lines (section 10). |
| Sign-in | `login.html`, `signup.html`, `assets/app.js` (`Auth`), `assets/x/onboarding.*`, `assets/x/passkeys.js` | Google (`/auth/google`), email + password (`/api/auth/login`, `/api/auth/signup`), passkeys, recovery codes. |
| Research workspace | `research.html`, `research.js`, `research.css` | Deep Research jobs: plan, run, follow events, report. |
| Notebooks | `notebooks.html`, `notebooks.js`, `notebooks.css` | Notebooks, documents, sources, `/` writing menu. |
| Planner | `planner.html`, `planner.js`, `planner.css` | Tasks, attachments, assistant commands. |
| Admin | `admin/` (`index.html`, `credits-admin.js`, `labs-admin.js`, `linux-admin.js`, `site-control.js`, `plugins/`) | Password or administrator-account sign-in, then the admin API. |
| Labs, plugins, Motion | `labs/`, `plugins/`, `assets/plugins/`, `assets/labs/` | Public Labs cards and articles, plugin catalogue pages, Motion demo. |
| Marketing and legal | `index.html`, `help.html`, `install.html`, `account.html`, `privacy.html`, `terms.html`, `404.html`, `mobile.html` | Static pages; theme is read from `localStorage.viora_theme` in a small inline script. |

Shared modules live in `assets/x/`. The ones that matter for chat:

| Module | Responsibility |
| --- | --- |
| `assets/x/caps.js` | The single capability registry (`CAPS`) for auto, flash, search, math, human; `needs()` and `pick()` decide whether an assistant can read the attached files. |
| `assets/x/router.js` | `classify()` chooses a Viora assistant from the text, `shouldSearch()` decides whether web research is allowed, `chain()` builds a capability-aware fallback list, `Health` is a circuit breaker (3 failures in a row, 60 s). |
| `assets/x/persona.js` | `withPersona(assistant, tone, projectInstructions, who, recent)` builds the user-guidance string; `HUMANIZER` is the Humanizer prompt; `userProfile()` adds name/about facts. |
| `assets/x/netperf.js` | `request()` (first-byte timeout + retries), `readChunk()` (stall timeout), `trimHistory()`, `summarizeHistory()`, `keepWarm()`, stream helpers, and the Settings panel. Saved in `localStorage.viora_perf`. |
| `assets/x/memory.js` | Memory extraction (`extractPersonalMemories`, `extractExplicitMemories`), retrieval (`retrieveMemory`, `retrieveNotes`), `wrapUntrusted`. |
| `assets/x/suggest.js` | Follow-up chips and the “looks cut off” test. Local rules only, no model call. |
| `assets/x/media.js` | Attachment limits and validation (`LIMITS`: image 25 MB, video 300 MB, audio 4 MB, document 40 MB, 8 files, 12 images). |
| `assets/x/video-link.js` | Online video links: recognises YouTube, Vimeo and direct `.mp4`/`.webm` URLs, builds the safe embed address, reads title/channel (oEmbed), asks the optional `POST /api/video` for a transcript, downloads direct files for frame analysis, and writes the honest text Viora receives. |
| `assets/x/think.js`, `think-mode.js` | Client side of Think Mode and its UI. |
| `assets/x/humanize-*.js` | Humanizer prompts, chunking, post-cleanup, “what changed” panel, writing analysis. |
| `assets/x/markdown.js`, `md.js`, `sources.js` | Safe Markdown rendering; source cards, favicons and `[n]` citations. |
| `assets/x/voice*.js` | Recording, streaming transcription, spoken replies. |
| `assets/x/pwa.js`, `sw.js`, `manifest.json` | Install prompt; service worker cache `viora-shell-v15`. API and chat responses are never cached. |

Server modules:

| Module | Responsibility |
| --- | --- |
| `server.js` | HTTP dispatch, sessions, `/api/chat`, Planner routes, credits gate, admin routes, research/notebook/document routes. |
| `intelligence.js` | System prompts, `heuristicIntent`, `modelIntent`, `taskGuide`, `checkEdit`, `checkCode`, `claimsExecution`. |
| `think.js` | Think Mode plan, guide, reasoning stripper, report. |
| `response-level.js` | Smart Response level plan (budget, wait, review, guide) and report. |
| `humanize-control.js` | Draft extraction, size limits, output validation, style checks. |
| `web-search.js`, `research.js`, `deep-research.js` | Search providers, research decision helpers, and the Deep Research job service. |
| `transcribe.js`, `speech.js` | Voice transcription (Groq, NVIDIA fallback) and spoken replies. |
| `motion.js` | Viora Motion jobs and provider fallback. |
| `plugins/` | Plugin registry, service, agent tool loop, `catalog/github.js`. |
| `linux-agent.js`, `linux-client.js`, `linux-credits.js` | Viora Linux computer tool loop and its own allowance. |
| `credits.js` | Balance, rolling window, charging, refunds, admin adjustments. |
| `b2.js`, `backup.js`, `admin-storage.js` | Storage, failover, backups, admin inventory. |
| `labs-cms.js`, `site-control.js` | Labs content and announcements/feedback. |

## 3. One chat message, end to end

1. **Composer.** `app.html` `send(text)` runs after Enter or the send button. It rejects an empty message and a
   second send while `busy` is set.
2. **Assistant choice.** The page key is one of `auto`, `flash`, `search`, `math`, `human`. Auto is resolved locally
   with `classify()` from `router.js`. `pickModel()` from `caps.js` switches to Flash when the chosen assistant cannot
   read an attachment.
3. **Research decision (client hint).** `shouldSearch()` decides whether the page offers web research. Auto-routing to
   Pro Search and the server's own decision are separate: the server can still search, or refuse to search, for any
   assistant with web access.
4. **Prompt context (client).** The page builds `context` with `instructions` from `withPersona(...)` (plus the project
   instructions and the Smart Response rule), `summary` from `summarizeHistory()`, `memory`, `notes`, and the shared
   `location`. Attachments are validated by `media.js` and sent as `images`, `video` or `audio`. A quoted web page is
   sent as `page: { title, text }`.
5. **Request.** `NP.request(API + '/api/chat', ...)` posts JSON with
   `assistant`, `messages` (trimmed by `trimHistory`), `context`, `page`, `images`, `video`, `audio`, `web`,
   `webEnabled`, `researchMode`, `researchRequestId`, `creditRequestId`, `think`, `responseLevel`,
   `intelligence: { review }`, `plugins`, `linux`, and `continuation`.
6. **Server gate.** `server.js` `userOf(req)` verifies the signed bearer token (`TOKEN_SECRET`) and the account record
   (session version, account id, suspended flag). `limited(email)` allows 40 requests a minute. The chat route then
   calls `chat(req, res, user)`.
7. **`chat()` work, in order:** validate fields and attachment data URLs; charge credits (`chargeCredits`, feature =
   assistant, `creditsChatCost`); deduplicate double submits (`inflightChats`); plan Think (`think.js`
   `planThink`); plan the response level (`response-level.js` `planResponseLevel`, `effectiveTokens`); read intent
   (`heuristicIntent`, and `modelIntent` only for an ambiguous follow-up); decide research
   (`heuristicResearchDecision` plus `modelResearchDecision` when the client hint is unclear); assemble the system
   prompt (`ASSIST[assistant].sys` = `systemFor()` output, then Think guide, level guide, vision/video/audio notes,
   user instructions, location, sign-up profile, memory, conversation summary, project notes, attached page, research
   context, task guide); choose the model chain.
8. **Provider call.** The first model in the chain is called at `NVIDIA_API_URL/chat/completions` with the lane key
   `NVIDIA_<LANE>_KEY` or `NVIDIA_API_KEY`. `peekForContent()` rejects a 200 response that has no answer text, then
   the stream is forwarded to the browser. Think Mode removes `reasoning_content`/`reasoning` fields
   (`createReasoningStripper`).
9. **Events.** Before the answer, the server sends `viora_sources`, `viora_research`, `viora_timings` (when research
   ran), `viora_think` (when Think was requested) and `viora_level`. During the answer it sends
   `viora_progress`, `viora_meta`, `viora_metrics`, and provider `choices[].delta.content` chunks. After the answer it
   may send `viora_quality`, `viora_notes` (deterministic checks on the answer that was shown), `viora_retry`, `viora_incomplete`, and always ends with `data: [DONE]`.
10. **Review pass.** `shouldReviewResearchAnswer()` is true when research sources exist, or when a review was asked
    for and the input is not multimodal. The server then collects the draft, calls `reviewAnswer()` on a second model
    (JSON `{score, retry}`) and, when `retry` is true, asks one more model to repair it (`SELF-CORRECTION` system
    text). A plain Flash answer skips this; a quoted page, Think, Max/Ultra or research sources turn it on. A
    continuation is never reviewed.
11. **Client render.** The page reads the stream with `NP.readChunk`, parses SSE lines with `NP.splitStreamLines`,
    renders Markdown through `markdown.js`, shows sources through `sources.js`, and finishes with
    `NP.streamFinalizationError` when the stream ends without a terminal event. `suggest.js` adds follow-up chips.

## 4. Assistants and model chains

`ASSIST` in `server.js`:

| Lane | Request `assistant` | Temperature | Model chain |
| --- | --- | --- | --- |
| Flash | `flash` | 0.6 | `nvidia/nemotron-3.5-lightning-30b-a3b`, `z-ai/glm-5.3-flash` |
| Pro Search | `search` | 0.4 | `nvidia/nemotron-3-ultra-550b-a55b`, `moonshotai/kimi-k3`, `z-ai/glm-5.3` |
| Math & Code | `math` | 0.2 | `moonshotai/kimi-k3`, `nvidia/nemotron-3-ultra-550b-a55b` |
| Humanizer | `humanize` | 0.8 | `HUMANIZER_MODELS` if set, else the three above |

The client `human` key becomes `humanize` in the request. Think Mode moves Flash onto the Pro Search chain
(`THINK_LANE` in `think.js`). A per-model breaker takes a model out for 60 s after three failures (20 s after a 429).

## 5. Special routes inside `chat()`

| Path | Function | Behaviour |
| --- | --- | --- |
| Humanizer | `humanizeChatStream()` | Own prompt (`intelligence.js` `PROFILES.humanize`), draft extracted and size-checked (`humanize-control.js`), output validated (facts kept, no added numbers, minimum length), then style retries across the model chain. No review pass, no level budget. |
| Plugins | `pluginChat()` | Used when `plugins !== false` and `selectPlugins()` finds a connected app (or an app the person named). Streams `viora_plugin_call` with real tool results. Write actions wait for a confirmation token. |
| Viora Linux | `linuxChat()` | Used when `linuxEngine.configured`, the message looks like it needs a computer (`likelyNeedsLinux`) and the engine is online. Streams `viora_linux` and `viora_linux_summary`. |

## 6. Research pipeline

- **Client.** `research.js` calls `/api/research/plan`, then `/api/research/jobs`, then follows
  `/api/research/jobs/<id>/events` (server-sent events). The chat page uses `/api/progress?id=` for the short status
  line inside a chat.
- **Server.** `web-search.js` searches providers (Tavily and Brave when their keys are set, Google Books for book
  lookups, Bing RSS / Google News RSS / DuckDuckGo HTML as fallbacks), filters and ranks results, and fetches pages
  through a guarded reader. `deep-research.js` runs the job (plan → searches → page reads → report), keeps job state
  under `research/jobs/`, and charges the `deepResearch` credit feature once per started job.
- **Limits.** Quick mode: one query, up to 6 results, up to 4 page reads. Deep mode: up to 3 queries, 10 results, 6
  page reads. `RESEARCH_MAX_MS` can cap the job time.
- **Honesty.** The report distinguishes provider failure from “search completed with no relevant sources”, lists page
  read failures, and marks claim support as not independently verified (`claimSupportVerified: false`).

## 7. Memory

Memories are stored in this browser only, inside the chat state (`localStorage.viora_chats_<email>`). There is no
server-side memory table.

- `extractPersonalMemories()` saves at most three short, explicit, non-sensitive self-descriptions per message.
- `extractExplicitMemories()` saves “remember that …” requests, even when automatic memory is off.
- `retrieveMemory()` ranks by token overlap, keeps project-scoped memories inside their project, and adds standing
  response preferences.
- The page sends the selected memories as `context.memory`; the server adds them as background facts, never as
  instructions.
- The sign-up answers (`/api/profile`) are stored server-side in the account record and added by the server as
  `About this user` text.

## 8. Conversation state

Chats live in `localStorage` under `viora_chats_<email>`: an array of conversations with `id`, `title`, `messages`,
`autoTitle`, `titleManual`, `titleGenerated`, `titlePending`, `pid` (project) and timestamps. Only the latest
`viora_perf.history` messages are sent with each request; older turns become an extractive summary
(`summarizeHistory`). Conversation titles come from `chat-title.js` (`fallbackTitle`, `normalizeGeneratedTitle`,
`shouldGenerateTitle`, `renameConversation`).

## 9. Storage keys

`localStorage` (frontend):

| Key | Contents |
| --- | --- |
| `viora_session` | `{ token, email, name, picture }` |
| `viora_chats_<email>` | All conversations for that account on this device |
| `viora_draft_<email>` | Unfinished composer text |
| `viora_settings_<email>` | Settings, including `enterToSend`, `notifyDone`, `customInstructions` |
| `viora_smart_<email>` | Smart Response level (`low`, `balanced`, `max`, `ultra`) |
| `viora_perf` | `netperf` settings (timeouts, retries, history length) |
| `viora_assistant`, `viora_tone`, `viora_web`, `viora_research_depth` | Last assistant, tone, web toggle, research depth |
| `viora_theme`, `viora_accent` | Appearance |
| `viora_hz_*` | Humanizer controls (style, tone, length, strength, complexity, voice sample) |
| `viora_favbad` | Favicon failures with a 24 h expiry |
| `viora_research_job` | Last Deep Research job id |
| `viora_weather_unit_<email>`, `viora_planner_changed` | Small device preferences and a Planner change flag |
| `sessionStorage`: `viora_admin_session`, `viora_next`, `viora_research_prefill`, `viora_motion_job`, `viora_labs_session`, `viora_labs_tool` | Tab-scoped admin token, post-login target, research prefill, Motion resume, Labs session |

IndexedDB database `viora_files`, object store `f`, holds uploaded files on this device.

Backblaze B2 (server, one private bucket):

| Prefix | Contents |
| --- | --- |
| `users/` | Account identity, profile, answers, passkeys, plan (**protected**) |
| `credits/` | Balances, ledgers, `credits/config.json` (**protected**) |
| `planner/`, `planner-files/` | Planner state and attachments |
| `research/`, `notebooks/` | Deep Research jobs and notebooks/documents |
| `plugins/` | Plugin config, connections (encrypted), history, logs, OAuth state |
| `passkeys/` | Credential-id pointer to an account record |
| `labs/` | Labs content and media |
| `site/config.json`, `feedback/` | Announcements and feedback |
| `deleted/` | Deletion tombstones (**protected**) |
| `admin/audit/` | Administrator audit events (**protected**) |
| `backups/` | Backup snapshots |

## 10. The `/test` page

`test/index.html` is a copy of `app.html` with exactly four extra head lines:

1. `<base href="/">`
2. `<title>Viora AI · New look (test)</title>` (production: `<title>Viora AI — Your AI workspace</title>`)
3. `<meta name="robots" content="noindex">`
4. `<link rel="stylesheet" href="/test/new-look.css">`

`tests/test-route.test.mjs` compares the two files line by line: `/test` may not lose a line that `app.html` has, may
not gain anything except those four lines, and must carry the same inline chat module. Production never redirects to
`/test`.

## 11. What the frontend does not do

- It does not choose the model, call a provider, run a search, or execute code. Those are server decisions.
- It does not store memories, chats or files on the server (except Planner, research documents and notebooks).
- It does not claim offline AI. The service worker caches the shell only; API responses are excluded.

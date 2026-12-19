# Viora website
Static site, no build step. Pages: index, login (Google), account, help, privacy, terms, 404.

## Deploy (Render → Static Site)
Build command: empty. Publish directory: `.`

## Edit at the top of `assets/app.js`
- `installUrl`: your Chrome Web Store link
- `supportEmail`: your real support address
- `authApi`: your Google sign-in server (set to viora-auth-website.onrender.com)

## Auth server settings (Render environment variables)
`SITE_URL` must be this site's exact URL, with no trailing slash.

---
## Sherlock username search (plugin)
Viora can check which websites have a profile under a username. It is a plugin on the auth server (`plugins/catalog/sherlock.js` in `viora-auth`) that calls the separate **sherlock-website** service (`Viora-Community/Osint-`, `https://sherlock-website.onrender.com`). This site only lists it in `/plugins/` (shown as **Always on**, nothing to connect); the browser never contacts the Sherlock service. Setup (`SHERLOCK_URL`, `SHERLOCK_API_KEY`) is in the `viora-auth` README under Plugins.

## Admin control center

The protected dashboard is available at `/admin/`. It displays account and server data only after the auth API verifies an administrator role. Set the comma-separated `ADMIN_EMAILS` bootstrap variable in the Viora auth service before use. See the [Viora auth server README](https://github.com/Mr-Hacker-2/Viora-auth#admin-control-center) for role and data limitations. The page intentionally marks metrics and controls unavailable when the current services do not provide them.

---
## v2 upgrade notes

### Look & feel: Viora extension colours + Settings
The whole site (marketing pages and web app) now opens in the **white (light) look** (originally green accent; see v4 below for the extension palette).
Users can switch to dark and change the accent in **Account → Appearance** or in the app via
**gear → Settings**. The web app supports both themes (layout in `assets/x/viora-theme.css`, light colours
in its last block). Saved per device in
`localStorage` (`viora_accent`, `viora_theme`). Code: `assets/x/accent.css` (colour tokens),
`assets/x/prefs.js` + `prefs.css` (applies the choice before first paint, renders the picker).

### Web sources with favicons (`assets/x/sources.js`, `sources.css`)
One shared module renders every web source: source cards (icon, site, domain, title, snippet), the
"Searched the web" block, inline `[1]` citation icons and attached-page chips. Only http(s) URLs become
links (`javascript:` etc. render as a non-clickable "Unavailable source"); links open with
`rel="noopener noreferrer nofollow"`.
Icon order: provider-supplied `favicon` (https, same registrable domain only) → icon service for the
**exact hostname** → neutral globe. Failures are remembered 24 h (`viora_favbad`); loaded icons are reused
so re-renders do not re-download. Icons are `<img>` tags with `referrerpolicy="no-referrer"` (images cannot run script).

**Privacy:** the default icon service is DuckDuckGo (`icons.duckduckgo.com`), so it learns which domains
appear in answers (not who you are or what you asked). To turn it off, put this before the module loads:
`<script>window.VIORA_FAVICON = { service: '' }</script>` — provider icons and the globe are then used.
To use another service set `service: 'https://your-host/icon?d={domain}'`.
If your search server can return a `favicon` field per source (`viora_sources: [{url,title,snippet,favicon}]`),
it is used first. `site`/`snippet` fields are also honoured.

### Attachments (`app.html`, `assets/x/media.js`, `caps.js`, `attach.css`)
* Content is sniffed (magic bytes), not just the extension: a renamed .exe is rejected; audio, BMP, AVI get a clear message.
* Each attachment shows a thumbnail, size, a live status (Reading… / Extracting frame 3 of 8 / Ready) and can be cancelled or removed; failures stay visible as "Not analysed — reason".
* Limits: 8 items, images 25 MB, video 300 MB, documents 40 MB (`LIMITS` in `media.js`). PDF attachments extract selectable text and include up to eight evenly sampled page images for visual analysis (charts, diagrams, screenshots, and scanned pages). When a PDF has no selectable text, OCR is attempted on the sampled pages. Short MP4 clips up to 2 minutes and 4 MB use NVIDIA Nemotron 3 Nano Omni for native video/audio understanding; larger MP4/WebM clips use up to eight timestamped frames and do not analyze audio in that fallback.
* `caps.js` is the single capability registry; if the chosen assistant can't read images/frames the message is sent to Viora Flash and the chat shows "Switched to Viora Flash: Humanizer can't read images." Your selection is not changed.
* Failed/interrupted answers get a Retry button that replaces the failed answer.

### Online videos (`assets/x/video-link.js`)
Add a video by link from **+ → Video link**, from **Attach a page or video**, or by pasting a link in the message box and pressing **Let Viora watch this video**.
* **YouTube and Vimeo** (watch, `youtu.be`, Shorts, embed and live links; unlisted Vimeo links keep their hash). The video is attached as a card with a **Watch** button that opens a player. The player is a `youtube-nocookie.com` or `player.vimeo.com` embed built only from a validated video id, so a pasted link can never put other markup or another site into the player. Viora receives the title and channel (from the provider's public oEmbed address; if that fails the link is still attached) and, **when the server provides one, the transcript**. Without a transcript Viora is told in so many words that it has only the title and link and must not describe the video; the page also says so after attaching.
* **Direct `.mp4` / `.m4v` / `.webm` links** (https only). The browser downloads the file (up to the 300 MB video limit, with progress) and sends it through the same frame analysis as an uploaded video, so Viora really sees it. Many hosts do not allow other sites to download their files; then the dialog says so and asks the person to upload the file instead.
* **Needs a backend change for transcripts.** `POST /api/video` (see `docs/API.md`) does not exist in `Viora-auth` yet. The page already calls it and treats a missing route as "no transcript". Until it exists, YouTube and Vimeo videos are playable and titled, but Viora cannot know what is said or shown in them. Viora cannot watch the pictures of a YouTube or Vimeo video; a transcript gives it the spoken words only.
* Privacy: the browser asks YouTube/Vimeo for the title (their oEmbed address) and the player loads from them only when someone presses **Watch**. Direct downloads send no cookies and no referrer.

### Chat service boundary and research limits
The chat/auth API runs separately from this static website in the `Viora-auth` repository. It now decides whether live research is needed from the request and conversation, independent of the selected answer model; Pro Search can answer stable facts directly, while Flash and Math & Code can use research when the request needs it. A fast classifier handles ambiguous factual requests, and a failed classification falls back to searching rather than silently skipping verification. The backend fetches up to four search-result pages through its guarded reader and supplies bounded page text and publication dates to the selected answer model. If a quick search finds no relevant results, it makes one focused retry. Book-content searches use Google Books records with exact-title matching; all results pass relevance filtering before being shown or sent to the model. Source-backed answers receive a separate quality review, with one bounded repair attempt when material omissions or unsupported claims are found.

Page retrieval is not independent claim verification: the API does not prove that every cited statement is supported, and the interface explicitly reports claim support as unverified. Standalone audio-file transcription and full-document page-by-page vision are not implemented. PDF visual analysis samples up to eight pages; conclusions about unrendered pages may be incomplete. Keep `caps.js` aligned with the actual backend capabilities.

---
## v3 upgrade notes

### White by default
Every page starts in light mode unless a visitor chose dark (`viora_theme`). The web app's three-column
layout used to exist only for dark; it now applies to both themes, with a light palette at the end of
`assets/x/viora-theme.css`.

### Speed & reliability (web app → gear → Settings)
Code: `assets/x/netperf.js` (+ `netperf.css`). Saved per device in `localStorage` (`viora_perf`).
- **Wait for the server** (default 60 s): the server is on a free host that sleeps, so a cold start can take a minute; after this long the request is retried.
- **Automatic retries** (default 2): dropped connections, timeouts and 429/502/503/504 are retried with a growing pause. The Stop button is never retried. The reply area says "trying again (2 of 3)…".
- **Stop a silent reply** (default 30 s): a stream that goes quiet is cut and what arrived is kept, with a note.
- **History sent** (default 30 messages): only the latest messages go with each question, so long chats stay fast and under the upload limit.
- **Keep the server awake**: pings it every ~8 minutes while the app is open and visible.
- **Put my message back if it could not be sent**, and **remember what I was typing** (draft).
- One-tap presets: Fastest / Balanced / Most reliable.

---
## v4 upgrade notes: the website now looks like the extension (7.24.4)

Same palette, type and shapes as the extension's side panel / tab:
- **Colours** (`assets/x/accent.css`, `assets/style.css`, `assets/x/viora-theme.css`): light = soft pink/blue pastel wash, white cards,
  `#f6f8fe` / `#e0e5f2` / `#1d1e2b`; dark = the extension's deep violet (`#17141f`, `#1d1929`, `#322a44`). The green is gone.
- **Accent**: default is the extension's violet. Like the extension, each assistant has its own hue (Flash violet, Deep Search sky,
  Math & Code mint, Automate amber, Humanizer rose); the web app switches hue with the chosen assistant (`html[data-model]`).
  Picking an accent under Settings pins one colour everywhere (`viora_accent`: blue, mint, amber, rose; violet = default behaviour).
  Old saved `green` values simply fall back to the default.
- **Shapes**: glass header, gradient "Viora" wordmark (violet to orange), pill chips with soft shadows, white floating composer (radius 26),
  round lilac send button, shadows instead of hard borders on cards.
- **Home page**: logo + light-weight "Welcome, what do you want me to do?" greeting, assistant chips use their own hue.
- **Fonts**: the Google Fonts (Inter / Space Grotesk) are no longer loaded; the site uses the same system font stack as the extension (faster, no third-party request).
- The web app keeps its three-column layout (chats / chat / tools), only recoloured to match.

---
## v5 upgrade notes: public-site visual refresh

- Home page rebuilt around a live product preview: split hero, interactive assistant demo with sources, stats strip, assistant and prompt galleries, feature bento, four-step install path, safety/automation panel, FAQ and dark CTA band.
- `assets/v5.css` loads after `assets/style.css` on the public pages only (`index`, `login`, `account`, `help`, `privacy`, `terms`, `404`); `app.html` is untouched.
- Responsive header keeps the theme control on mobile, assistant/help chip rails start at the first item, legal pages use full-width cards, and the footer is rebuilt for small screens.
- Accessibility: WCAG AA contrast across public pages, visible focus styles and reduced-motion support; axe scans report zero A/AA violations.
---
## v6 upgrade notes: research, files, memory and downloads

- **Auto routing** (`assets/x/router.js`) now prioritizes explicit research and fact-checking requests and recognizes citations, verification, evidence, studies and references. The routing evaluation cases and unit tests include these patterns.
- **Answer quality guidance** (`assets/x/persona.js`) now asks Deep Search to prefer primary sources, cross-check important claims, respect dates, cite only sources actually returned by the search system, and disclose when usable search results are unavailable. Coding and file-analysis guidance also emphasizes uncertainty and honest capability limits.
- **PDF understanding** (`app.html`) extracts selectable text, sends up to eight evenly sampled page images for visual analysis, and tries OCR on sampled pages when the PDF has no selectable text. OCR may contain mistakes, and sampled-page analysis may miss details on pages that were not sent.
- **User-controlled memory**: a bookmark/note action on an AI reply saves the related question to the existing per-device Memory list. Memory remains opt-in, editable and deletable; it is stored in this browser/device and does not automatically sync across devices.
- **Reliability** (`assets/x/netperf.js`) retries transient 408, 425, 429 and common 5xx responses as well as network failures. Stop requests are still not retried; the existing regenerate/retry action remains available.
- **Phone-to-PC source download**: `download-site.html` links to the repository ZIP and explains how to transfer it from a phone and extract it on Windows. This downloads source code; it does not install the website as an offline application.
- **Backend boundary**: this repository chooses Viora assistant modes. The underlying provider/model selection, search provider, returned sources and server-side fallback are controlled by the separate chat server. These front-end changes cannot guarantee provider-level routing or make the server's web results more reliable without changes to that server.

---
## v7 upgrade notes: emoji-forward replies

- **Emojis in every reply** (`assets/x/persona.js`): Warm uses at least one emoji in every reply, usually 2 to 4; Very expressive uses several. Serious or distressing topics get one gentle emoji (💙) and a calm tone. Emojis never appear in code, URLs, quotes, citations or numbers. Visitors who chose Plain in Settings (`viora_tone`) keep it, and rewrite tools (Humanizer) stay plain.
- **Guardrails in the prompt**: no emojis inside code blocks, URLs, quotes, citations or numbers, and none when the user is upset or the topic is a serious medical, legal or safety matter. Rewrite tools (Humanizer) stay plain.
- Removed the "emojis are optional" lines in the base prompt and the Flash guide that worked against the setting.
- **Model**: the website sends `context.instructions` plus per-request flags (`think`, `responseLevel`, `continuation`, `plugins`, `linux`, optional `max_tokens`); the server (`Viora-auth/server.js`) picks the NVIDIA model, applies the level's budget and review rule, and appends these instructions to its system prompt. Pro Search already leads with `nvidia/nemotron-3-ultra-550b-a55b`.
- Service worker cache bumped so returning visitors get the new prompt (the current name is `viora-shell-v15` in `sw.js`).

---
## v8 upgrade notes: Humanizer

- **Own prompt** (`HUMANIZER` in `assets/x/persona.js`): the Humanizer no longer receives the chat base prompt (which asked for tables, bold and emojis). It gets focused editing guidance: preserve facts, qualifications, voice and structure; improve awkward phrasing without forced sentence patterns; support six styles and three rewrite strengths; and return copyable plain text.
- **Clean-up** (`assets/x/humanize-post.js`): removes preambles, wrapping quotes, markdown emphasis and invisible characters from the displayed plain-text rewrite. It preserves punctuation and changes no other wording.
- **No guarantee**: AI detectors disagree with each other and can flag human writing, so no rewriter can promise a fixed score. Test with the detector you care about.

---
## v9 upgrade notes: link logos and a visible Humanizer

- **Link logos** (`decorateLinks` in `assets/x/sources.js`): every web link in an answer now gets a tiny site logo, not only citations that match the search results. It reuses the existing icon logic (provider icon, then icon service, then a globe), skips unsafe or non-http(s) links, and never decorates a link twice. The privacy note under v2 applies: the icon service sees which domains appear in answers.
- **Humanizer working state**: the output card shows a moving progress bar, a pulsing WORKING / DONE badge and a live word count while it writes.
- **Humanizer "what changed" panel** (`assets/x/humanize-stats.js`): after each rewrite, shows length, sentence variety, AI-style phrases and em dashes before and after. These are measurements of the text, not an AI-detector score, and the panel says so.
- **Natural-writing checks** (`Viora-auth/humanize-control.js`): a rewrite that keeps every fact is then held against stock phrases, flat sentence rhythm, one repeated sentence opener and paragraphs of equal length. Only habits the rewrite adds count, so the writer's own style is never an error. One more attempt is made, and the better result is shown. Viora has no detector score, and the help page says so.

---
## v10 upgrade notes: Pro Search 2.0

- **Quick Search / Deep Research**: Pro Search adds a per-device depth selector. Quick keeps a single search pass. Deep makes up to three bounded queries, deduplicates and ranks up to 10 results, and attempts to read up to six pages. Comparison prompts are split into focused subject searches; technical, scientific, and current-news topics add a tailored query.
- **Source context**: cards show the page retrieval state, expandable retrieved-page excerpts, a broad topic-match label, and broad source-type hints (government, academic, documentation). These hints affect ranking modestly; they are not a reliability verdict.
- **Live activity and Stop**: the website polls the authenticated, short-lived `/api/progress` route while research is running. Stopping the chat aborts search, page retrieval, and provider requests. The progress route only returns a caller's own request state.
- **Reports**: research replies can be copied with their question and source list or exported as Markdown, including search execution status, relevant sources, page retrieval errors, and evidence limitations.
- **Evidence limits**: Viora still does not independently verify claim-by-claim citation support or conduct an open-ended search loop. Search providers include Google Books for title-specific book searches, Bing RSS and Google News RSS, with DuckDuckGo HTML as fallback. Search is bounded and source ranking uses heuristics; verify consequential claims independently.
- **Backend**: the interface is in this repository; query expansion, ranking, guarded page retrieval, progress state, and cancellation are in the separate `Viora-auth` repository. Deploy both repositories for the full workflow.

## v11 upgrade notes: the home page is the `/test` landing design

- The public home (`index.html`) now opens on the same landing page as `/test`: the dark sky and horizon, "What can I help you with today?", the composer, and five idea chips. The landing styles are scoped to the home view, so the marketing page keeps its own look.
- The composer saves the message with `assets/x/prompt-handoff.js` and sends guests to sign-up and signed-in visitors to `app.html`; the chat reads the saved prompt. The home page and `/test` share `assets/x/landing.js`.
- The previous marketing page is unchanged and sits behind **Viora Extension** (the landing navigation, the site header link and `#extension`). "Back to home" returns, and `#assistants`, `#features` and the other section links open that view and scroll to the section.
- `tests/home-views.test.mjs` keeps the landing home, the scoped styles, the hidden default and the deep links wired; `tests/landing.test.mjs` keeps the prompt handoff.

## Writing documents

Writing requests such as essays, reports, emails and stories render in a dedicated document card with copy, select, regenerate and edit actions, plus a word count. The card contains the actual assistant response; when the topic needs current information, the existing research workflow supplies real sources and citations.

---
## Accounts and sign-up questions (Backblaze B2)
Sign in and Sign up both go through Google, and every account is saved in a private Backblaze B2 bucket by the
auth server (`Viora-auth` repo). The website never holds Backblaze keys. After Google, any account that has not
answered the sign-up questions sees a required popup with 5 multiple-choice questions
(`assets/x/onboarding.js`, `onboarding.css`). The questions live in `Viora-auth/profile.js` and are sent to the site,
so change them in one place. Answers are saved to B2 and given to the AI as background about the person.
`login.html?mode=signup` opens the page on the Sign up tab.
Setup is on the auth server: see `Viora-auth/README.md` for the `B2_*` environment variables.

## Rewards

`rewards.html` (+ `rewards.js`, `assets/x/rewards.css`) is the Rewards page, reached from **More → Rewards** in the chat sidebar (it is not a main nav item). It shows the point counter, the 10,000-point progress bar, the free-year reward card with the claim button, the fire streak, the longest streak and today's status.

All numbers come from the auth server (`GET /api/rewards`); the page can only acknowledge the notification and ask to claim, and the server checks both. `assets/x/rewards-live.js` runs in the chat app: after each answer it reads the state and shows the "+10 Points Earned!" notice the server left. The chat requests send the browser time zone (`tz`) so the server can work out the user's own calendar day. Pure helpers are in `assets/x/rewards-core.js` (tested in `tests/rewards-core.test.mjs`).

The Rewards icon is `assets/rewards-icon.svg`. It is a placeholder drawing: replace that one file (keep the name) with your own artwork and every place updates.

## The `/test` and `/test/app` pages

`/test` is a preview of the landing page that the home page now uses (`test/index.html`, `test/landing.css`). The
behaviour is shared with the home page in `assets/x/landing.js`. A message typed there is saved in the browser
(`assets/x/prompt-handoff.js`), the visitor signs up, and the chat opens with the message ready to send.

`test/app/index.html` is the development copy of `app.html`. It is the same chat code with four different head lines: a
`<base href="/">`, a `noindex` robots tag, a "(test)" title, and `/test/new-look.css`. `tests/test-route.test.mjs`
guards that: it fails if `/test/app` loses a line that `app.html` has, if it gains anything except those four lines, or if
the inline chat module differs from production. Production is never redirected to `/test/app`.

Changes tried on `/test/app` first must be copied to `app.html` before release; the test tells you when the two pages
drift apart.

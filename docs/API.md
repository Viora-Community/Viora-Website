# Viora API reference

This lists the routes the static site calls on `Viora-auth`. The base URL is each page's `API` constant
(`https://viora-auth-website.onrender.com` in the current code). See [ARCHITECTURE](./ARCHITECTURE.md) for how these
routes fit together and [TESTING](./TESTING.md) for how they are tested.

## Conventions

- **Auth**: `Authorization: Bearer <token>`. The token is signed with `TOKEN_SECRET`, lasts 30 days, and carries the
  account id and session version. A route marked **admin** also needs an administrator role on the account or the
  tab-scoped admin token from `POST /api/admin/login`.
- **Errors**: JSON `{ "error": "message" }`, sometimes with `code` (for example `rate_limited`, `duplicate_request`,
  `credits_unavailable`). The chat stream can fail after a `200`, in which case the error arrives as an event.
- **Rate limits**: most routes allow 40 requests a minute per account; research 120; credits 90; passkeys 20; speech
  120; voice input 20 recordings a minute. Limits live in `server.js` (`limited`, `voiceLimited`, `speakLimited`).
- **Feature flags**: a route can answer `503` when its storage or key is missing. The flag names are listed per route.

## 1. Sign-in and sessions

| Method | Path | Auth | Body / query | Response |
| --- | --- | --- | --- | --- |
| GET | `/auth/google` | public | `?site=1&mode=signin\|signup&terms=1&email=` or `?ext=<chrome-extension-id>` | 302 to Google, then to `SITE/login.html#token=…` (or the extension callback) |
| GET | `/auth/callback` | public | `code`, `state` | 302 back to the site with `#token`, `email`, `name`, `picture` or `#error` |
| POST | `/api/auth/signup` | public | `{ email, password, terms? }` | `{ token, email, name }`; needs `B2_*` |
| POST | `/api/auth/login` | public | `{ email, password }` | `{ token, email, name, picture }` |
| POST | `/api/auth/recover` | public | `{ email, recoveryCode, newPassword }` | `{ ok: true }`, new session; removes passkeys |
| GET | `/api/verify` | bearer | — | `{ email, name, picture, pictureBase, bio, pictureRemoved }` or 401. The legacy `?token=` form is still accepted |
| GET | `/api/profile` | bearer | — | `{ questions, onboarded, answers }` |
| POST | `/api/profile` | bearer | `{ answers }` | `{ ok: true }`; answers are validated against `profile.js` |
| GET | `/api/account/plan` | bearer | — | `{ premium, premiumUntil, credits, creditStatus, enforced, name, createdAt, provider }` |
| POST | `/api/account/profile` | bearer | `{ name, bio?, picture? }` (bio max 280; picture is an uploaded `https` image link; an empty picture removes it) | `{ ok: true, name, bio, picture, pictureRemoved }` |
| GET/POST | `/api/account/recovery-codes` | bearer | POST `{ password }` | `{ codes, remaining }` (shown once) |
| POST | `/api/account/password` | bearer | `{ currentPassword, newPassword }` | `{ token }`; other devices are signed out |
| POST | `/api/account/sessions/revoke-others` | bearer | `{ password }` | `{ token }` |
| POST | `/api/account/delete` | bearer | `{ email, confirmation: "DELETE" }` | `{ ok: true, deleted: true }`; writes a tombstone and removes storage |
| POST | `/api/location` | bearer | `{ lat, lon, accuracy?, clear? }` | `{ ok: true }`; needs `B2_*` |
| GET | `/api/account/passkeys` | bearer | — | `{ passkeys: [{ id, name, createdAt, lastUsedAt, synced }], needsPassword }` |
| POST | `/api/account/passkeys` | bearer | `{ name, response }` | `{ passkeys }` |
| POST | `/api/account/passkeys/options` | bearer | `{ password? }` | `{ options }`; needs `SITE_URL` and `@simplewebauthn/server` |
| POST | `/api/account/passkeys/rename` | bearer | `{ id, name }` | `{ passkeys }` |
| POST | `/api/account/passkeys/remove` | bearer | `{ id, password? }` | `{ passkeys }` |
| POST | `/api/auth/passkey/options` | public | `{}` | `{ flowId, options }` |
| POST | `/api/auth/passkey/verify` | public | `{ flowId, response }` | `{ token, email, name, picture, provider }` |

## 2. Chat and progress

| Method | Path | Auth | Body | Notes |
| --- | --- | --- | --- | --- |
| POST | `/api/chat` | bearer | see below | Server-sent events; charged as the chosen feature |
| POST | `/api/read` | bearer | `{ url }` | `{ text }` from the guarded page reader |
| GET | `/api/progress` | bearer | `?id=<requestId>` | `{ step, detail }`; owner-scoped, in memory for 2 minutes |

`/api/chat` body:

| Field | Type | Meaning |
| --- | --- | --- |
| `assistant` | `flash` \| `search` \| `math` \| `humanize` | Lane (the page sends `humanize` for Humanizer) |
| `messages` | `[{ role, content }]` | Last 24 messages; each clipped to 20,000 characters |
| `context` | object | `instructions`, `summary`, `memory[]`, `notes`, `location` |
| `page` | `{ title, text }` | A quoted web page, treated as untrusted data |
| `images` | data URL[] | Up to 12 `data:image/jpeg\|png\|webp;base64,…`, each ≤ 5 MB string |
| `video` | data URL | `data:video/mp4;base64,…`, ≤ 6 MB string |
| `audio` | data URL | `data:audio/wav\|mpeg\|flac;base64,…`, ≤ 6 MB string |
| `web`, `webEnabled` | boolean | Client research permission |
| `researchMode` | `quick` \| `deep` | Depth for Pro Search |
| `researchRequestId` | string | Owner key for `/api/progress` |
| `creditRequestId` | string | Idempotency key; a repeat returns 409 and is not charged twice |
| `think` | boolean | Think Mode (`true` only) |
| `responseLevel` | `low` \| `balanced` \| `max` \| `ultra` | Smart Response level |
| `intelligence.review` | boolean | Ask for the review pass |
| `plugins` | boolean | `false` disables the plugin tool loop |
| `linux` | boolean | `false` disables Viora Linux |
| `continuation` | boolean | Finish a cut-off answer; never reviewed |
| `max_tokens`, `temperature` | number | Client override; `max_tokens` can only lower the level budget |

SSE events (`data: {json}` lines, ending with `data: [DONE]`):

| Event key | When | Payload |
| --- | --- | --- |
| `viora_sources` | research ran | Source array (url, title, snippet, page excerpt) |
| `viora_research` | research ran | Mode, queries, outcome, page counts, `verification: "not_independent"` |
| `viora_timings` | research ran | `{ searchMs, sourceFetchMs }` |
| `viora_think` | `think: true` | `{ requested, applied, strongerModel, review, providerReasoningMode, model }` |
| `viora_level` | always | `{ level, applied, maxTokens, review, researchDepth: "unchanged" }` — `maxTokens` is the budget actually sent |
| `viora_progress` | during work | `{ step, detail }` (`understand`, `search`, `sources`, `writing`, `complete`, `incomplete`) |
| `viora_meta` | first token | `{ model, modelHeaderMs }` |
| `viora_metrics` | research/humanizer | Model, page counts, timing |
| `viora_quality` | review ran | `{ reviewed, retried }` |
| `viora_notes` | a careful answer had a finding | `{ notes: string[] }` — deterministic checks: a lost number, link or quotation in an edit, a code block that failed a syntax check, or a claim that code was run |
| `viora_retry` | repair or retry | `{ model, reason? }` |
| `viora_incomplete` | stream ended early | `{ message }` |
| `viora_plugin_call` | plugin tool | Tool name, input summary, real result |
| `viora_linux`, `viora_linux_summary` | Linux tool | Command, exit code, output, summary |
| `choices[].delta.content` | streaming | Answer text |

## 3. Voice

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| GET | `/api/transcribe` | bearer | — | `{ available, providers: { groq, nvidia }, maxBytes }` |
| POST | `/api/transcribe?language=en&requestId=` | bearer | Raw audio, `Content-Type` of `audio/webm`, `audio/mp4`, `audio/ogg`, `audio/wav`, `audio/flac`, `audio/mpeg` | `{ text, empty, language, duration, provider }` |
| GET | `/api/speak` | bearer | — | `{ available, model, voices, defaultVoice, maxChars }` |
| POST | `/api/speak` | bearer | `{ text, voice, replyId }` | `audio/wav` |

Flags: `GROQ_API_KEY`, `VOICE_STT_PROVIDER`, `VOICE_MAX_BYTES`, `VOICE_DISABLED`, `GROQ_TTS_MODEL`,
`SPEECH_DISABLED`. The NVIDIA speech-to-text fallback needs `ffmpeg` on the server.

## 4. Credits

| Method | Path | Auth | Response |
| --- | --- | --- | --- |
| GET | `/api/credits` | bearer | Balance view from `credits.js` (`allowance`, `allowanceRemaining`, `bonus`, `remaining`, `used`, `total`, reset time) plus `enabled`, `unlimited`, `catalog` and a short ledger; charged responses also set `X-Viora-Credits` |

Flags: `CREDITS_ENABLED`, `CREDITS_DEFAULT_ALLOWANCE`, `CREDITS_FAIL_OPEN`; the admin config overrides the first two
once saved. Without `B2_*` the route reports `enabled: false, unlimited: true`.

## 5. Planner

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| GET | `/api/planner/state` | bearer | — | Safe planner state |
| POST | `/api/planner/attachments` | bearer | `{ taskId, name, contentType, data (base64) }` | `{ ok, attachment, state }`; ≤ 3 MB, 20 per task |
| GET | `/api/planner/attachments/<id>?taskId=` | bearer | — | File download |
| POST | `/api/planner/attachments/remove` | bearer | `{ taskId, attachmentId }` | `{ ok, state }` |
| POST | `/api/planner/actions` | bearer | `{ actions: [...], confirmed? }` | `{ ok, results, state }`; 1–50 actions |
| POST | `/api/planner/assistant` | bearer | `{ command, selectedTaskIds, requestId, timeZone }` | Assistant plan; charged as `planner` |
| POST | `/api/planner/assistant/confirm` | bearer | `{ confirmationId }` | Applies a plan that needs confirmation |

Needs `B2_*`. The assistant also uses `NVIDIA_*`.

## 6. Deep Research, notebooks and documents

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| POST | `/api/research/plan` | bearer | `{ topic, instructions, structure, sourcePreferences }` | `{ plan }` |
| POST | `/api/research/jobs` | bearer | brief + `{ plan, manualUrls, bookId, requestId }` | 202 job |
| GET | `/api/research/jobs` | bearer | — | `{ jobs }` |
| GET | `/api/research/jobs/<uuid>` | bearer | — | Job |
| GET | `/api/research/jobs/<uuid>/events` | bearer | — | SSE `event: job` until a terminal status |
| POST | `/api/research/jobs/<uuid>/cancel` | bearer | — | Job |
| POST | `/api/research/jobs/<uuid>/retry` | bearer | — | 202 Job |
| POST | `/api/research/jobs/<uuid>/sources` | bearer | `{ action: "add"\|"remove", url?, sourceId? }` | Job; only before the report is written |
| GET | `/api/notebooks?q=` | bearer | — | `{ notebooks }` |
| POST | `/api/notebooks` | bearer | `{ title, description? }` | 201 notebook |
| GET/PUT/DELETE | `/api/notebooks/<uuid>` | bearer | PUT `{ title, description, pinned }` | Notebook |
| POST | `/api/notebooks/<uuid>/documents` | bearer | `{ title, content }` | 201 document |
| GET/PUT/DELETE | `/api/documents/<uuid>` | bearer | PUT document fields | Document |
| POST | `/api/documents/<uuid>/continue` | bearer | — | Prefill for a new research job |
| GET | `/api/documents/<uuid>/export` | bearer | — | `text/markdown` download |
| DELETE | `/api/documents/<uuid>/sources/<sourceId>` | bearer | — | Document |

Needs `B2_*`. Research needs at least one working search provider: `TAVILY_API_KEY` and/or
`BRAVE_SEARCH_API_KEY` for the best results, with the built-in RSS/HTML fallbacks; `RESEARCH_MAX_MS` caps job time.

## 7. Plugins (connected apps)

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| GET | `/api/plugins` | bearer | — | Catalogue plus connection state |
| GET | `/api/plugins/<id>` | bearer | — | Plugin detail |
| GET | `/api/plugins/<id>/status` | bearer | — | `{ connected, needsReconnect, account }` |
| POST | `/api/plugins/<id>/connect` | bearer | `{}` | `{ url }` to the provider |
| GET | `/api/plugins/<id>/callback` | public redirect | `code`, `state`, `installation_id` | 302 back to the site |
| POST | `/api/plugins/<id>/disconnect` | bearer | `{}` | `{ ok }` |
| POST | `/api/plugins/<id>/actions/<action>` | bearer | `{ input }` | Result; write actions return 202 and a confirmation token |
| POST | `/api/plugins/confirm` | bearer | `{ token, typed? }` | Result after confirmation |
| GET | `/api/plugins/history` | bearer | — | Last 100 executions (no content) |

Flags: `PLUGIN_ENCRYPTION_KEY` (required), `PLUGIN_ENCRYPTION_KEY_PREVIOUS`, `GITHUB_APP_CLIENT_ID`,
`GITHUB_APP_CLIENT_SECRET`, `GITHUB_APP_SLUG`, `GITHUB_WEB_URL`, `GITHUB_API_URL`.

## 8. Viora Motion and Viora Linux

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| GET | `/api/motion/status` | bearer | — | Availability, providers, limits, active job |
| POST | `/api/motion/generate` | bearer | `{ image, prompt, seconds, quality, aspect }` | 202 job |
| POST | `/api/motion/prompt` | bearer | `{ mode: improve\|expand\|ideas\|tips, prompt, thumbnail? }` | Prompt help |
| GET | `/api/motion/jobs/<id>` | bearer | — | Job |
| GET | `/api/motion/jobs/<id>/video` | bearer | — | `video/mp4` |
| DELETE | `/api/motion/jobs/<id>` | bearer | — | `{ ok }`; cancels a running job |
| GET | `/api/linux/usage` | bearer | — | `{ enabled, limit, used, remaining, windowHours, resetsAt }` |

Motion flags: `MOTION_DISABLED`, `MOTION_PROVIDERS`, `MOTION_DAILY_LIMIT`, `MOTION_GLOBAL_DAILY_LIMIT`,
`MOTION_MAX_CONCURRENT`, `MOTION_TIMEOUT_MS`, `MOTION_PROVIDER_TIMEOUT_MS`, `MOTION_COOLDOWN_MS`,
`MOTION_PROVIDER_COOLDOWN_MS`, `MOTION_POLL_MS`, `MOTION_MAX_IMAGE_BYTES`, `MOTION_PROMPT_PER_MINUTE`,
`NVIDIA_VIDEO_KEY`, `NVIDIA_VIDEO_URL`, `NVIDIA_VIDEO_STATUS_URL`,
`FAL_VIDEO_KEY`/`FAL_KEY`, `REPLICATE_VIDEO_KEY`/`REPLICATE_API_TOKEN`. Linux needs `LINUX_ENGINE_URL` and
`LINUX_ENGINE_SECRET`; `LINUX_CREDITS_PER_WINDOW`, `LINUX_WINDOW_HOURS`, `LINUX_MAX_STEPS`.

## 9. Labs, notices and feedback

| Method | Path | Auth | Body | Response |
| --- | --- | --- | --- | --- |
| GET | `/api/labs/content` | public | — | `{ tools, articles }` |
| GET | `/api/labs/media/<id>` | public | — | Image bytes, long cache |
| GET | `/api/site/notices` | public | — | Live banners and maintenance notice |
| POST | `/api/feedback` | public | `{ kind, message, website (honeypot), page }` | `{ ok: true }`; 6 per hour per address |

## 10. Administrator routes

All routes below need an administrator identity (`ADMIN_EMAILS` or a stored role) or the tab token from
`POST /api/admin/login` (`ADMIN_ACCESS_PASSWORD`). The routes never return secrets.

| Group | Routes |
| --- | --- |
| Sign-in and session | `POST /api/admin/login` (public, rate-limited), `GET /api/admin/session` |
| Overview | `GET /api/admin/overview`, `/models`, `/health`, `/activity`, `/settings`, `POST /checkin` |
| Users | `GET /api/admin/users?q=&status=&plan=&role=&page=`, `POST /users/role`, `/users/status`, `/users/premium`, `/users/credits` |
| Credits | `GET/POST /api/admin/credits/config`, `GET /credits/users`, `/credits/user`, `POST /credits/adjust`, `GET /credits/audit` |
| Storage | `GET /storage/accounts`, `/storage/tigris?prefix=&cursor=`, `/storage/summary`, `/storage/objects`, `POST /storage/failover/resync`, `/storage/failover/copy-existing`, `/storage/diagnose`, `/storage/test`, `/storage/preview`, `/storage/delete` |
| Backups | `GET /backup/status`, `POST /backup/run`, `POST /backup/verify` |
| Linux | `GET /linux/status`, `/linux/history`, `/linux/usage`, `POST /linux/suspend`, `/linux/resume`, `/linux/restart`, `/linux/workspace/reset` |
| Voice | `GET /api/admin/voice`, `POST /voice/enabled` |
| Site | `GET/POST /api/admin/site`, `GET /api/admin/feedback`, `POST /feedback/update`, `/feedback/delete` |
| Labs | `GET/POST /api/admin/labs/tools`, `GET/POST /api/admin/labs/articles`, `DELETE /admin/labs/articles/<id>`, `GET/POST /api/admin/labs/media`, `GET /api/admin/labs/media/<id>` |
| Plugins | `GET/POST /api/admin/plugins`, `GET /plugins/logs`, `POST /plugins/recount`, `POST /plugins/categories`, `DELETE /plugins/categories/<id>`, `POST /plugins/<id>/health` |

Storage and backup routes need `B2_*`; backups also need `BACKUP_ENABLED` and, for the second account,
`B2_SECONDARY_*` (or `B2_BACKUP_*`) with `B2_SECONDARY_ENABLED`. Motion, Labs media and admin labs images store
files in the same bucket.

`GET /storage/accounts`, `POST /storage/diagnose` and `POST /storage/test` cover three providers: `primary`,
`secondary` and `tigris`. Tigris is the failover fallback when `TIGRIS_ACCESS_KEY_ID`, `TIGRIS_SECRET_ACCESS_KEY`
and `TIGRIS_BUCKET` are set (`TIGRIS_ENDPOINT` and `TIGRIS_REGION` are optional). `GET /storage/tigris` is a
read-only page of names, sizes and dates (never file contents or keys) for the `/admin` view; the other
object screens still use Backblaze. Its `saves` field is the last 20 copies to the active fallback
(time, key, operation, ok/failed, error) held in server memory, so it resets on restart. It also says
whether failover is enabled and why not, and it includes the one-off `seed` copy of existing files. The Tigris card in `/admin` lists missing variables; `diagnose` and
`test` never return secret values.

# Sullivan- — Mini App Design and Phase 1 Foundation

## Product decisions

- Access: Telegram Mini App only. No standalone public web application in V1.
- AI: integrated and billed through Sullivan tokens/quotas.
- Visual direction: Modern Tech; dark-first interface, high contrast, electric-blue accent, compact mobile-first navigation.
- AI generation: one result per request. Users can edit or regenerate; no automatic publication.
- AI provider: Groq is the initial provider, accessed through a server-side adapter. The provider can be replaced without exposing credentials to the Mini App.

## Product structure

Primary navigation:
1. Overview
2. AI Studio
3. Posts
4. Calendar
5. Channels
6. Analytics
7. Subscription
8. Settings

Settings sections:
- Account
- Appearance
- Language
- AI preferences (tone, default language, length, emoji/hashtag preferences)
- Notifications
- Security and sessions
- Privacy and account deletion

The Mini App is opened from the Telegram bot. The backend must validate the raw Telegram Web App initData signature and auth_date. Client-side initDataUnsafe is display-only and must never be accepted as authentication proof.

## Proposed visual system (initial direction, subject to visual review)

- Base background: deep navy/charcoal (#0B1020)
- Main surfaces: layered blue-black (#141B2D)
- Primary accent: electric blue (#4F7CFF)
- Secondary accent: cyan (#22D3EE), used sparingly
- Text: near-white (#F4F7FF), muted slate for secondary information
- Typography: Inter or Manrope; strong hierarchy, readable small-screen sizes
- Components: 12–16px corner radius, subtle borders, restrained shadows, clear active/focus states
- Layout: mobile-first, Telegram safe-area aware, bottom navigation for core destinations, settings accessible from profile/avatar

## Current repository baseline (inspected)

The feature branch now contains an initial, working Mini App/API foundation. This section describes the checked-in implementation, not the original proposal.

- Runtime: Node.js, CommonJS; existing Telegram bot entry remains `main.js`.
- Bot workflows and domain modules remain in `commands/` and `lib/`.
- ORM: Sequelize 6.37.x. SQLite is the local/default dialect; PostgreSQL can be selected with `DB_DIALECT=postgres` and `DATABASE_URL` when the `pg` driver is installed.
- Models include User, Channel, Referral, ConnectedChannel and ScheduledPost.
- API: lightweight Node.js `http` server in `api/server.js`; it currently exposes `/health`, `/api/me`, `/api/overview`, `/api/channels` and `/api/posts`.
- Authentication: API requests use the raw Telegram Web App `initData` in an `Authorization: tma ...` header. The server verifies Telegram's HMAC signature and `auth_date`; user-owned channel and post reads are scoped to the authenticated Telegram ID.
- Mini App: static HTML/CSS/JavaScript under `miniapp/`, not the proposed React/Vite implementation. Overview, Posts and Channels call the API. Calendar, Analytics, Subscription and Settings are placeholders.
- Database startup currently runs Sequelize model sync followed by tracked migrations. Production schema changes still require a rehearsed migration/backup plan.
- Existing CI checks syntax and builds the Docker image; automated unit tests currently cover Telegram initData verification only. API/database integration tests and cross-user isolation tests remain outstanding.
- The API currently reuses Telegram `initData` directly as its request credential. It does not yet exchange it for a short-lived server-side session or implement single-use replay protection. Do not describe replay protection as implemented.
- Deployment configuration exists, but this audit does not change production services or environment variables.

## Phase 1 — audit and foundations

### Findings to address

1. SQLite is the only configured dialect. PostgreSQL support and a controlled migration path are prerequisites before introducing multiple long-running services.
2. The current User model uses telegramId as its primary key. Preserve compatibility with existing bot code while designing API ownership and foreign-key relationships.
3. ConnectedChannel uses telegramChatId as its primary key and stores ownerTelegramId. Every API query must scope records by the authenticated Telegram user; never trust an owner ID supplied by the client.
4. Scheduled-post runner polls due records every 30 seconds and updates status after sending. Before running multiple workers, add atomic claiming/locking and retry/failure states to avoid duplicate publication.
5. Token spending currently updates the User row directly. AI usage requires transactional debits, idempotency keys, usage records, and refunds on provider failure.
6. The bot's existing post builder is in commands/post.js and is wired from main.js. Preserve it. commands/start.js also contains a separate makePost placeholder; do not mistake that placeholder for the active post builder.
7. Existing plans and token rules are in config/pricing.js. Do not silently change FREE/PRO/BUSINESS entitlements or prices.
8. Existing npm check validates syntax, but there are no meaningful automated integration tests for auth, permissions, billing, or scheduling yet.

### Target service boundaries

- miniapp: React + TypeScript + Vite static frontend, opened only inside Telegram in V1.
- api: Node.js HTTP API, initially Express, responsible for Telegram initData verification, sessions, authorization, settings, posts, channels, AI requests and billing.
- bot: existing Telegram bot; add a Mini App launch button/menu entry only after a public HTTPS URL exists.
- worker: durable scheduled-post and notification processing. Keep single-worker execution until locking is implemented.
- database: PostgreSQL through Sequelize; retain SQLite only for local compatibility if needed during transition.
- AI adapter: provider-neutral interface with one configured provider, one output per request, usage/cost logging and token accounting.

### Phase 1 work sequence

1. Add a PostgreSQL-compatible Sequelize configuration while preserving SQLite local mode.
2. Add explicit migrations and a backup/restore procedure; do not use sync({ alter: true }) in production.
3. Add integration tests for existing bot models and core ownership rules.
4. Define and test Telegram initData verification and API session creation.
5. Add shared authorization helpers that scope every user-owned resource to the authenticated Telegram ID.
6. Add transactional token ledger primitives before exposing AI billing.
7. Add scheduler claiming/locking before enabling more than one worker.
8. Add API health/readiness checks and CI coverage for the new packages.

## Explicitly deferred

- No production Groq API key or generation token price is committed to the repository.
- No production database migration until a Railway PostgreSQL instance, backup, migration rehearsal and rollback plan are available.
- No public browser login; Telegram-only authentication for V1.
- No multi-provider AI UI; one provider adapter at a time.
- No analytics promises beyond data Telegram actually exposes.
- No automatic AI publication.
- No deployment or production environment changes as part of this documentation-only foundation commit.

## Acceptance criteria for Phase 1

- Existing bot syntax checks and Docker build remain green.
- SQLite local mode remains usable during the transition.
- PostgreSQL can be configured without hard-coded credentials.
- Migrations are repeatable and tested against a disposable database.
- API authentication rejects invalid, expired and replayed Telegram initData.
- User A cannot read or mutate User B's channels, posts, settings or token ledger.
- Token debit/refund operations are atomic and idempotent.
- Scheduled jobs cannot be claimed by two workers at once.


## Groq AI Studio integration

- Provider endpoint: `https://api.groq.com/openai/v1/chat/completions`.
- Default model: `openai/gpt-oss-120b`; override with `GROQ_MODEL` after checking the model is enabled for the account.
- Server-only secret: `GROQ_API_KEY`. Never add it to frontend code, HTML, browser storage or public repository files.
- Generation endpoint: authenticated `POST /api/ai/generate`; accepts a prompt up to 6,000 characters and returns one editable draft.
- The endpoint uses the existing Telegram initData authentication, a five-requests-per-minute in-memory user limit, and the existing atomic token debit helper.
- `AI_GENERATION_TOKEN_COST` must be set to a positive integer before generation is enabled. It is intentionally blank in the example environment because the product owner has not approved a token price. Failed provider requests refund the debit.
- Rate-limit state is process-local and resets on restart; production multi-instance deployments need shared rate limiting. The current Telegram initData authentication also remains the existing foundation and has not yet been exchanged for short-lived API sessions.
- The Mini App includes an AI Studio screen. Generation remains unavailable until the server has a Groq key and an explicitly chosen token cost.


## Sullivan AI quota policy (Groq free-tier protection)

- AI generation costs 10 Sullivan tokens per successful generation; configure `AI_GENERATION_TOKEN_COST=10` on the server.
- Per-user daily generation limits: FREE 2, PRO 5, BUSINESS 10.
- Shared Sullivan cap: 80 generation reservations per UTC day, leaving headroom below Groq's published free daily token allowance.
- API rate limit is 5 requests per minute per user and 5 requests per minute globally; output is capped at 500 completion tokens and prompts at 3,000 characters.
- Failed provider calls and failed token debits release the quota reservation; failed provider calls also refund the Sullivan token debit.
- These daily counters are currently in-memory and reset on server restart. Before running multiple API instances or treating quotas as abuse-proof, move them to shared persistent storage with atomic reservations.

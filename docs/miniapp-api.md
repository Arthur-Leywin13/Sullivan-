# Sullivan Telegram Mini App API

The API is a separate Node process from the Telegram bot. It uses the existing Sequelize models and database.

## Start

`npm run api`

Configuration:
- `TELEGRAM_TOKEN`: required; used only on the server to validate Telegram's signed Mini App initData.
- `MINIAPP_API_PORT`: optional, defaults to `PORT` or `3001`.
- `MINIAPP_ORIGIN`: optional exact browser origin allowed by CORS. Set this to the deployed Mini App origin; do not use a wildcard in production.

## Authentication

Send the raw Telegram Web App `initData` in the `Authorization` header as `tma <initData>`. The server validates its HMAC signature and auth date. Never send `initDataUnsafe` as proof of identity. The client must not store or invent a Telegram user ID to authenticate.

## Read endpoints

- `GET /health`: process health, no user data.
- `GET /api/me`: authenticated user's profile, plan and token balance.
- `GET /api/overview`: plan, tokens and counts.
- `GET /api/channels`: channels filtered by authenticated owner.
- `GET /api/posts`: scheduled posts filtered by authenticated owner.

All user endpoints are read-only in this first API slice. No publish, schedule, billing, plan changes, or token mutation endpoint is exposed yet.

## Authorization invariants

- The Telegram identity comes only from verified initData.
- Every user-owned query scopes by the server-derived `ownerTelegramId`.
- No endpoint accepts an owner ID from query parameters or request bodies.
- Responses omit rich message bodies and reply markup.
- Responses are marked `no-store`.

## Deployment note

This API can currently run with the database driver already installed in the repository. PostgreSQL is not enabled until the `pg` dependency and its npm lockfile entries are generated together and verified with `npm ci`. Do not switch Railway's database URL before that step and a rehearsed SQLite-to-PostgreSQL data migration.

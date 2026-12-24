# PostgreSQL cutover runbook

## Current state

Sullivan- currently uses Sequelize with SQLite at `DATABASE_PATH`. The bot's existing
models and user IDs must remain compatible during the transition. No production database
has been migrated by this change.

## Prerequisites

- Create a PostgreSQL service in the Railway project for Sullivan-.
- Add the official `pg` driver to dependencies and regenerate `package-lock.json`
  with `npm install pg` in a Node 22 environment.
- Configure the application to select PostgreSQL explicitly from `DATABASE_URL` or
  `DB_DIALECT=postgres`; do not silently switch an existing deployment.
- Keep SQLite available for local development until the import has been verified.
- Take a consistent SQLite backup and store it outside the application container.
- Record row counts for users, channels, connected channels, referrals and scheduled posts.

## Migration rehearsal

1. Stop bot writes or use a consistent SQLite snapshot.
2. Create a disposable PostgreSQL database.
3. Create the schema using the current Sequelize models.
4. Copy data while preserving Telegram IDs, primary keys, timestamps and token balances.
5. Reset PostgreSQL sequences for integer auto-increment primary keys.
6. Compare row counts and representative records.
7. Test referrals, channel ownership, plan checks and scheduled-post processing.
8. Verify timestamps and BIGINT Telegram identifiers are preserved exactly.
9. Test rollback by restoring the pre-migration backup and switching the service back to SQLite.

## Production cutover

- Schedule a maintenance window and stop the bot/worker.
- Take a final consistent SQLite backup.
- Import into Railway PostgreSQL and run validation checks.
- Set `DB_DIALECT=postgres` and `DATABASE_URL` using Railway's private reference variable.
- Deploy exactly one application instance initially.
- Verify bot startup, account balances, connected channels and scheduled jobs.
- Keep the SQLite backup untouched until the PostgreSQL deployment has been accepted.

Never delete the SQLite volume or old backup as part of the cutover itself.

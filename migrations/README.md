# Database migrations

The application currently creates missing tables with `sequelize.sync()` and never uses
`alter: true`. The baseline migration records the point from which explicit schema
migrations begin; it does not modify existing tables.

## Rules

1. Never use `sequelize.sync({ alter: true })` or `force: true` in production.
2. Add one timestamped JavaScript file per schema change:
   `YYYYMMDDHHMM-description.js`.
3. Export an `up({ queryInterface, Sequelize, transaction })` function.
4. Make every migration safe to run once and execute DDL/DML through the supplied
   transaction where the dialect supports transactional DDL.
5. Back up the production database and rehearse migrations against a copy before rollout.
6. Do not run multiple application instances that can apply migrations simultaneously.
   Run migrations as a single release step before scaling workers.

Example:

```js
module.exports = {
    async up({ queryInterface, Sequelize, transaction }) {
        await queryInterface.addColumn('users', 'displayName', {
            type: Sequelize.STRING,
            allowNull: true
        }, { transaction });
    }
};
```

The current SQLite schema remains the compatibility baseline. PostgreSQL cutover is a
separate operation and must not be attempted until the `pg` driver is installed,
a Railway PostgreSQL service exists, a consistent backup is available, and the
migration/import has been rehearsed.

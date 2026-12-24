const sequelize = require('../src/database');
const { seedRequiredChannels } = require('./channels');
const { runMigrations } = require('./migrations');

async function initializeDatabase() {
    console.log('Sullivan database: authenticating SQLite connection');
    await sequelize.authenticate();

    // Preserve existing model-based table creation while schema migrations are introduced.
    // Do not use alter:true or force:true here.
    console.log('Sullivan database: synchronizing models');
    await sequelize.sync();

    console.log('Sullivan database: applying migrations');
    await runMigrations(sequelize);

    console.log('Sullivan database: seeding required channels');
    await seedRequiredChannels();
    console.log('Sullivan database: initialization complete');
}

module.exports = {
    sequelize,
    initializeDatabase
};

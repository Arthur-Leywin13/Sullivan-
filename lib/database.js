const sequelize = require('../src/database');
const { seedRequiredChannels } = require('./channels');
const { runMigrations } = require('./migrations');

async function initializeDatabase() {
    await sequelize.authenticate();

    // Preserve existing model-based table creation while schema migrations are introduced.
    // Do not use alter:true or force:true here.
    await sequelize.sync();
    await runMigrations(sequelize);

    await seedRequiredChannels();
}

module.exports = {
    sequelize,
    initializeDatabase
};

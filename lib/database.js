const sequelize = require('../src/database');
const { seedRequiredChannels } = require('./channels');

async function initializeDatabase() {
    await sequelize.authenticate();

    // Safe for production: create missing tables without altering existing schemas.
    await sequelize.sync();

    await seedRequiredChannels();
}

module.exports = {
    sequelize,
    initializeDatabase
};

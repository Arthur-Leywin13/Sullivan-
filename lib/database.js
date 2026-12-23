const sequelize = require('../src/database');
const { seedRequiredChannels } = require('./channels');


async function initializeDatabase() {
    await sequelize.authenticate();
    await sequelize.sync({ alter: true });
    await seedRequiredChannels();
}


module.exports = {
    sequelize,
    initializeDatabase
};

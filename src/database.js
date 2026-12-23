const fs = require('node:fs');
const path = require('node:path');
const { Sequelize } = require('sequelize');

const storagePath = process.env.DATABASE_PATH
    || path.join(__dirname, '..', 'data', 'database.sqlite');

fs.mkdirSync(path.dirname(storagePath), { recursive: true });

const sequelize = new Sequelize({
    dialect: 'sqlite',
    storage: storagePath,
    logging: false,
    retry: {
        max: 3
    }
});

module.exports = sequelize;

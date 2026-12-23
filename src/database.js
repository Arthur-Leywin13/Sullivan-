const fs = require('node:fs');
const path = require('node:path');
const { Sequelize } = require('sequelize');

const dialect = (process.env.DB_DIALECT || 'sqlite').toLowerCase();

let sequelize;
if (dialect === 'postgres') {
    if (!process.env.DATABASE_URL) {
        throw new Error('DATABASE_URL is required when DB_DIALECT=postgres');
    }
    try {
        require.resolve('pg');
    } catch {
        throw new Error('PostgreSQL selected but the pg driver is not installed. Run npm install pg and commit the updated package-lock.json before deployment.');
    }
    sequelize = new Sequelize(process.env.DATABASE_URL, {
        dialect: 'postgres',
        logging: false,
        pool: { max: 5, min: 0, acquire: 30000, idle: 10000 },
        retry: { max: 3 }
    });
} else if (dialect === 'sqlite') {
    const storagePath = process.env.DATABASE_PATH
        || path.join(__dirname, '..', 'data', 'database.sqlite');
    fs.mkdirSync(path.dirname(storagePath), { recursive: true });
    sequelize = new Sequelize({
        dialect: 'sqlite',
        storage: storagePath,
        logging: false,
        retry: { max: 3 }
    });
} else {
    throw new Error('DB_DIALECT must be either sqlite or postgres');
}

module.exports = sequelize;

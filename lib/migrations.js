const fs = require('node:fs');
const path = require('node:path');
const { DataTypes } = require('sequelize');

const MIGRATIONS_DIR = path.join(__dirname, '..', 'migrations');

async function runMigrations(sequelize) {
    const MigrationMeta = sequelize.define('MigrationMeta', {
        name: {
            type: DataTypes.STRING,
            allowNull: false,
            primaryKey: true
        }
    }, {
        tableName: 'SequelizeMeta',
        timestamps: false,
        freezeTableName: true
    });

    await MigrationMeta.sync();

    const files = fs.readdirSync(MIGRATIONS_DIR)
        .filter((file) => /^\d{12,}-.+\.js$/.test(file))
        .sort();

    for (const file of files) {
        const alreadyApplied = await MigrationMeta.findByPk(file);
        if (alreadyApplied) continue;

        const migrationPath = path.join(MIGRATIONS_DIR, file);
        delete require.cache[require.resolve(migrationPath)];
        const migration = require(migrationPath);

        if (!migration || typeof migration.up !== 'function') {
            throw new Error(`Migration ${file} must export an up function`);
        }

        await sequelize.transaction(async (transaction) => {
            await migration.up({
                queryInterface: sequelize.getQueryInterface(),
                Sequelize: require('sequelize'),
                transaction
            });

            await MigrationMeta.create({ name: file }, { transaction });
        });

        console.log(`Applied database migration: ${file}`);
    }
}

module.exports = { runMigrations };

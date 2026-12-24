'use strict';

module.exports = {
    async up({ queryInterface, Sequelize, transaction }) {
        const columns = await queryInterface.describeTable('users', { transaction });
        const additions = [
            ['timezone', { type: Sequelize.STRING, allowNull: false, defaultValue: 'UTC' }],
            ['notificationsEnabled', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true }],
            ['notifyOnPostSent', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true }],
            ['notifyOnPostFailed', { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: true }],
            ['preferredChannelTelegramId', { type: Sequelize.STRING, allowNull: true }]
        ];
        for (const [name, definition] of additions) {
            if (!columns[name]) {
                await queryInterface.addColumn('users', name, definition, { transaction });
            }
        }
    },

    async down({ queryInterface, transaction }) {
        const columns = await queryInterface.describeTable('users', { transaction });
        for (const name of ['preferredChannelTelegramId', 'notifyOnPostFailed', 'notifyOnPostSent', 'notificationsEnabled', 'timezone']) {
            if (columns[name]) await queryInterface.removeColumn('users', name, { transaction });
        }
    }
};

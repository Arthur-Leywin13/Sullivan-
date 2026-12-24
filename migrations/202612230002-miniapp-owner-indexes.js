module.exports = {
    async up({ queryInterface, transaction }) {
        await queryInterface.addIndex('connected_channels', ['ownerTelegramId'], {
            name: 'connected_channels_owner_telegram_id_idx',
            transaction
        });
        await queryInterface.addIndex('scheduled_posts', ['ownerTelegramId', 'status', 'scheduledAt'], {
            name: 'scheduled_posts_owner_status_schedule_idx',
            transaction
        });
    },

    async down({ queryInterface, transaction }) {
        await queryInterface.removeIndex('scheduled_posts', 'scheduled_posts_owner_status_schedule_idx', { transaction });
        await queryInterface.removeIndex('connected_channels', 'connected_channels_owner_telegram_id_idx', { transaction });
    }
};

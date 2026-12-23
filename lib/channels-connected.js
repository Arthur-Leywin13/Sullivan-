const { ConnectedChannel } = require('../src/models');
const { User } = require('../src/models');
const { isOwnerId } = require('./owner');


async function saveConnectedChannel(ownerTelegramId, chat, botStatus) {
    if (!chat?.id) return null;

    if (isOwnerId(ownerTelegramId)) {
        const canPost = ['administrator', 'creator', 'member'].includes(botStatus);
        const [channel] = await ConnectedChannel.upsert({
            telegramChatId: String(chat.id),
            ownerTelegramId: String(ownerTelegramId),
            name: chat.title || chat.username || String(chat.id),
            username: chat.username || null,
            canPost
        }, { returning: true });
        return channel;
    }

    const existing = await ConnectedChannel.findByPk(String(chat.id));
    if (existing) {
        await existing.update({
            ownerTelegramId: String(ownerTelegramId),
            name: chat.title || chat.username || String(chat.id),
            username: chat.username || null,
            canPost: ['administrator', 'creator', 'member'].includes(botStatus)
        });
        return existing;
    }

    const user = await User.findByPk(String(ownerTelegramId));
    const plan = user?.statusPlan || 'FREE';
    const count = await ConnectedChannel.count({ where: { ownerTelegramId: String(ownerTelegramId) } });

    if (plan === 'PRO' && count >= 5) {
        return { limitReached: true, plan };
    }

    const canPost = ['administrator', 'creator', 'member'].includes(botStatus);
    const [channel] = await ConnectedChannel.upsert({
        telegramChatId: String(chat.id),
        ownerTelegramId: String(ownerTelegramId),
        name: chat.title || chat.username || String(chat.id),
        username: chat.username || null,
        canPost
    }, { returning: true });

    return channel;
}


async function removeConnectedChannel(chatId) {
    await ConnectedChannel.destroy({ where: { telegramChatId: String(chatId) } });
}


async function getConnectedChannels(ownerTelegramId) {
    return ConnectedChannel.findAll({
        where: { ownerTelegramId: String(ownerTelegramId) },
        order: [['createdAt', 'DESC']]
    });
}
module.exports = {
    saveConnectedChannel,
    removeConnectedChannel,
    getConnectedChannels
};

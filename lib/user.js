const { User } = require('../src/models');
const { isOwnerId } = require('./owner');


async function ensureReferralCode(user) {
    const telegramId = String(user.telegramId);
    if (user.referralCode === telegramId) return telegramId;

    await user.update({ referralCode: telegramId });
    return telegramId;
}


async function getOrCreateUser(telegramUser) {
    if (!telegramUser?.id) {
        throw new Error('Telegram user id is required');
    }

    const telegramId = String(telegramUser.id);
    const [user] = await User.findOrCreate({
        where: { telegramId },
        defaults: {
            telegramId,
            firstName: telegramUser.first_name || null,
            username: telegramUser.username || null,
            language: 'en',
            referralCode: telegramId
        }
    });

    await user.update({
        firstName: telegramUser.first_name || null,
        username: telegramUser.username || null
    });
    if (!isOwnerId(user.telegramId) && user.planExpiresAt && new Date(user.planExpiresAt) <= new Date() && user.statusPlan !== 'FREE') {
        await user.update({ statusPlan: 'FREE', planExpiresAt: null });
    }
    await ensureReferralCode(user);

    return user;
}


async function getUserByTelegramId(telegramId) {
    return User.findByPk(String(telegramId));
}


module.exports = {
    getOrCreateUser,
    getUserByTelegramId,
    ensureReferralCode
};

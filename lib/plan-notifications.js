const { Op } = require('sequelize');
const { User } = require('../src/models');
const { isOwnerId } = require('./owner');


const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;


async function notifyPlansExpiring(api) {
    const now = new Date();
    const inTwoDays = new Date(now.getTime() + TWO_DAYS_MS);

    const users = await User.findAll({
        where: {
            statusPlan: { [Op.ne]: 'FREE' },
            planExpiresAt: {
                [Op.gt]: now,
                [Op.lte]: inTwoDays
            },
            planExpiryReminderSentAt: null
        }
    });

    for (const user of users) {
        if (isOwnerId(user.telegramId)) continue;
        try {
            await api.sendMessage({
                chat_id: Number(user.telegramId),
                text: [
                    '˹ ᴘʟᴀɴ ᴇxᴘɪʀᴀᴛɪᴏɴ ʀᴇᴍɪɴᴅᴇʀ ˼',
                    '',
                    `Your ${user.statusPlan} plan expires on ${new Date(user.planExpiresAt).toISOString()}.`,
                    'You will need to renew it within 2 days.'
                ].join('\n')
            });
            await user.update({ planExpiryReminderSentAt: now });
        } catch (error) {
            console.error('Could not send plan expiry notification:', error);
        }
    }
}


function startPlanNotificationRunner(api) {
    notifyPlansExpiring(api).catch(console.error);
    return setInterval(() => {
        notifyPlansExpiring(api).catch(console.error);
    }, 24 * 60 * 60 * 1000);
}


module.exports = {
    notifyPlansExpiring,
    startPlanNotificationRunner
};

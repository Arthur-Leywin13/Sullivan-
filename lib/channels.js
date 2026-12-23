const { channelRequired } = require('../config/env');
const { Channel } = require('../src/models');


function telegramChatIdFromHref(href) {
    try {
        const username = new URL(href).pathname.split('/').filter(Boolean)[0];
        return username ? `@${username}` : null;
    } catch {
        return null;
    }
}


async function seedRequiredChannels() {
    for (const channel of channelRequired) {
        await Channel.findOrCreate({
            where: { href: channel.href },
            defaults: {
                name: channel.name,
                telegramChatId: telegramChatIdFromHref(channel.href),
                isRequired: true
            }
        });
    }
}


module.exports = {
    seedRequiredChannels
};

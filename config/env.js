require('dotenv').config();

function loadRequiredChannels() {
    const raw = process.env.REQUIRED_CHANNELS;
    if (!raw) return [];

    let channels;
    try {
        channels = JSON.parse(raw);
    } catch {
        throw new Error('REQUIRED_CHANNELS must be valid JSON.');
    }

    if (!Array.isArray(channels)) {
        throw new Error('REQUIRED_CHANNELS must be a JSON array.');
    }

    for (const channel of channels) {
        if (!channel || typeof channel.name !== 'string' || typeof channel.href !== 'string') {
            throw new Error('Each REQUIRED_CHANNELS item needs string name and href fields.');
        }

        let url;
        try {
            url = new URL(channel.href);
        } catch {
            throw new Error('A REQUIRED_CHANNELS href is not a valid URL.');
        }

        if (url.protocol !== 'https:' || !['t.me', 'telegram.me'].includes(url.hostname)) {
            throw new Error('Required channel links must use an HTTPS Telegram URL.');
        }
    }

    return channels;
}

module.exports = {
    channelRequired: loadRequiredChannels(),
    NAME_BOT: process.env.BOT_NAME || 'Sullivan Post Manager',
    TELEGRAM_TOKEN: process.env.TELEGRAM_TOKEN || null,
    OWNER_ID: process.env.OWNER_ID ? process.env.OWNER_ID.trim() : null,
    OWNER_URL: (process.env.OWNER_URL || '').trim() || 'https://t.me/baek_siyun',
    OFFICIAL_CHANNEL: process.env.OFFICIAL_CHANNEL || null
};

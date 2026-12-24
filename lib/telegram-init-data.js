const crypto = require('node:crypto');

const DEFAULT_MAX_AGE_SECONDS = 24 * 60 * 60;
const DEFAULT_FUTURE_TOLERANCE_SECONDS = 30;

function verifyTelegramInitData(initData, botToken, options = {}) {
    if (typeof initData !== 'string' || !initData.trim()) {
        throw new Error('Telegram initData is required');
    }
    if (typeof botToken !== 'string' || !botToken.trim()) {
        throw new Error('Telegram bot token is required');
    }

    const params = new URLSearchParams(initData);
    const values = new Map();

    for (const [key, value] of params.entries()) {
        if (values.has(key)) {
            throw new Error(`Duplicate Telegram initData parameter: ${key}`);
        }
        values.set(key, value);
    }

    const receivedHash = values.get('hash');
    if (!receivedHash || !/^[a-f0-9]{64}$/i.test(receivedHash)) {
        throw new Error('Telegram initData hash is missing or invalid');
    }

    const authDateValue = values.get('auth_date');
    if (!authDateValue || !/^\d+$/.test(authDateValue)) {
        throw new Error('Telegram initData auth_date is missing or invalid');
    }

    const checkString = [...values.entries()]
        .filter(([key]) => key !== 'hash')
        .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
        .map(([key, value]) => `${key}=${value}`)
        .join('\n');

    const secretKey = crypto
        .createHmac('sha256', 'WebAppData')
        .update(botToken)
        .digest();

    const calculatedHash = crypto
        .createHmac('sha256', secretKey)
        .update(checkString)
        .digest();

    const suppliedHash = Buffer.from(receivedHash, 'hex');
    if (suppliedHash.length !== calculatedHash.length
        || !crypto.timingSafeEqual(suppliedHash, calculatedHash)) {
        throw new Error('Telegram initData signature is invalid');
    }

    const now = options.now ?? Math.floor(Date.now() / 1000);
    const maxAgeSeconds = options.maxAgeSeconds ?? DEFAULT_MAX_AGE_SECONDS;
    const futureToleranceSeconds = options.futureToleranceSeconds
        ?? DEFAULT_FUTURE_TOLERANCE_SECONDS;
    const authDate = Number(authDateValue);

    if (!Number.isSafeInteger(authDate)) {
        throw new Error('Telegram initData auth_date is invalid');
    }
    if (authDate > now + futureToleranceSeconds) {
        throw new Error('Telegram initData was issued in the future');
    }
    if (now - authDate > maxAgeSeconds) {
        throw new Error('Telegram initData has expired');
    }

    let user;
    if (values.has('user')) {
        try {
            user = JSON.parse(values.get('user'));
        } catch {
            throw new Error('Telegram initData user payload is invalid JSON');
        }
        if (!user || typeof user !== 'object' || Array.isArray(user)
            || typeof user.id !== 'number' || !Number.isSafeInteger(user.id) || user.id <= 0) {
            throw new Error('Telegram initData user ID is invalid');
        }
    }

    return {
        user: user || null,
        authDate,
        queryId: values.get('query_id') || null
    };
}

module.exports = { verifyTelegramInitData };

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { verifyTelegramInitData } = require('../lib/telegram-init-data');

const BOT_TOKEN = '123456:TEST_TOKEN';
const NOW = 1_800_000_000;

function signedInitData(fields) {
    const entries = Object.entries(fields);
    const checkString = entries
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, value]) => `${key}=${value}`)
        .join('\n');
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const hash = crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');
    return new URLSearchParams([...entries, ['hash', hash]]).toString();
}

test('accepts a valid, fresh Telegram initData payload', () => {
    const initData = signedInitData({
        auth_date: String(NOW),
        query_id: 'query-123',
        user: JSON.stringify({ id: 42, first_name: 'Arthur' })
    });

    const result = verifyTelegramInitData(initData, BOT_TOKEN, { now: NOW });
    assert.equal(result.user.id, 42);
    assert.equal(result.queryId, 'query-123');
    assert.equal(result.authDate, NOW);
});

test('rejects an invalid signature', () => {
    const initData = signedInitData({ auth_date: String(NOW) })
        .replace('auth_date%3D', 'auth_date%3D');
    assert.throws(
        () => verifyTelegramInitData(`${initData}&user=%7B%22id%22%3A1%7D`, BOT_TOKEN, { now: NOW }),
        /signature is invalid/
    );
});

test('rejects expired payloads', () => {
    const initData = signedInitData({ auth_date: String(NOW - 900) });
    assert.throws(
        () => verifyTelegramInitData(initData, BOT_TOKEN, { now: NOW, maxAgeSeconds: 600 }),
        /expired/
    );
});

test('rejects payloads issued too far in the future', () => {
    const initData = signedInitData({ auth_date: String(NOW + 60) });
    assert.throws(
        () => verifyTelegramInitData(initData, BOT_TOKEN, { now: NOW }),
        /future/
    );
});

test('rejects duplicate parameters', () => {
    const initData = signedInitData({ auth_date: String(NOW) });
    assert.throws(
        () => verifyTelegramInitData(`${initData}&auth_date=${NOW}`, BOT_TOKEN, { now: NOW }),
        /Duplicate/
    );
});

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

process.env.TELEGRAM_TOKEN = '123456:TEST_TOKEN';
const { authenticate } = require('../api/server');

const BOT_TOKEN = process.env.TELEGRAM_TOKEN;

function signedInitData(fields) {
    const entries = Object.entries(fields);
    const checkString = [...entries]
        .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
        .map(([key, value]) => `${key}=${value}`)
        .join('\n');
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const hash = crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');
    return new URLSearchParams([...entries, ['hash', hash]]).toString();
}

function requestWith(initData) {
    return { headers: { authorization: initData === null ? undefined : `tma ${initData}` } };
}

test('rejects a missing Telegram authorization header with 401', () => {
    assert.throws(
        () => authenticate({ headers: {} }),
        (error) => error.statusCode === 401
    );
});

test('rejects an invalid Telegram signature with 401, not 500', () => {
    const initData = signedInitData({
        auth_date: String(Math.floor(Date.now() / 1000)),
        user: JSON.stringify({ id: 42, first_name: 'Test' })
    });
    assert.throws(
        () => authenticate(requestWith(initData.replace(/hash=[^&]+/, `hash=${'0'.repeat(64)}`))),
        (error) => error.statusCode === 401
    );
});

test('rejects expired Telegram initData with 401', () => {
    const initData = signedInitData({
        auth_date: '1',
        user: JSON.stringify({ id: 42 })
    });
    assert.throws(
        () => authenticate(requestWith(initData)),
        (error) => error.statusCode === 401
    );
});

test('accepts valid fresh Telegram initData and returns its user', () => {
    const initData = signedInitData({
        auth_date: String(Math.floor(Date.now() / 1000)),
        user: JSON.stringify({ id: 42, first_name: 'Test' })
    });
    assert.equal(authenticate(requestWith(initData)).id, 42);
});

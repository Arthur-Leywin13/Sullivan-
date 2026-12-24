const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.TELEGRAM_TOKEN = '123456:API_TEST_TOKEN';
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sullivan-api-test-'));
process.env.DATABASE_PATH = path.join(tempDir, 'test.sqlite');

const { sequelize, ConnectedChannel, ScheduledPost } = require('../src/models');
const { createApiServer } = require('../api/server');

const BOT_TOKEN = process.env.TELEGRAM_TOKEN;
let server;
let baseUrl;

function signedInitData(userId, firstName) {
    const fields = {
        auth_date: String(Math.floor(Date.now() / 1000)),
        user: JSON.stringify({ id: userId, first_name: firstName })
    };
    const checkString = Object.entries(fields)
        .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
        .map(([key, value]) => `${key}=${value}`)
        .join('\n');
    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
    const hash = crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');
    return new URLSearchParams([...Object.entries(fields), ['hash', hash]]).toString();
}

async function apiGet(route, userId, firstName = 'Test') {
    const initData = signedInitData(userId, firstName);
    return fetch(`${baseUrl}${route}`, {
        headers: { Authorization: `tma ${initData}` }
    });
}

test.before(async () => {
    await sequelize.sync({ force: true });
    await ConnectedChannel.bulkCreate([
        { telegramChatId: '-1001001', ownerTelegramId: '101', name: 'User A channel', canPost: true },
        { telegramChatId: '-1002002', ownerTelegramId: '202', name: 'User B channel', canPost: true }
    ]);
    await ScheduledPost.bulkCreate([
        { ownerTelegramId: '101', channelTelegramId: '-1001001', richMessage: 'A post', scheduledAt: new Date(Date.now() + 60000), status: 'scheduled' },
        { ownerTelegramId: '202', channelTelegramId: '-1002002', richMessage: 'B post', scheduledAt: new Date(Date.now() + 120000), status: 'scheduled' }
    ]);
    server = createApiServer();
    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
    if (server?.listening) await new Promise((resolve) => server.close(resolve));
    await sequelize.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
});

test('health endpoint remains public', async () => {
    const response = await fetch(`${baseUrl}/health`);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true, service: 'sullivan-miniapp-api' });
});

test('API rejects invalid Telegram initData with HTTP 401', async () => {
    const response = await fetch(`${baseUrl}/api/me`, {
        headers: { Authorization: 'tma auth_date=1&hash=invalid' }
    });
    assert.equal(response.status, 401);
    assert.deepEqual(await response.json(), { error: 'unauthorized' });
});

test('user A can only read user A channels and scheduled posts', async () => {
    const channelsResponse = await apiGet('/api/channels', 101, 'User A');
    assert.equal(channelsResponse.status, 200);
    const channels = await channelsResponse.json();
    assert.deepEqual(channels.channels.map((item) => item.name), ['User A channel']);

    const postsResponse = await apiGet('/api/posts', 101, 'User A');
    assert.equal(postsResponse.status, 200);
    const posts = await postsResponse.json();
    assert.equal(posts.posts.length, 1);
    assert.equal(posts.posts[0].channelTelegramId, '-1001001');
});

test('user B cannot read user A channels or scheduled posts', async () => {
    const channelsResponse = await apiGet('/api/channels', 202, 'User B');
    assert.equal(channelsResponse.status, 200);
    const channels = await channelsResponse.json();
    assert.deepEqual(channels.channels.map((item) => item.name), ['User B channel']);

    const postsResponse = await apiGet('/api/posts', 202, 'User B');
    assert.equal(postsResponse.status, 200);
    const posts = await postsResponse.json();
    assert.equal(posts.posts.length, 1);
    assert.equal(posts.posts[0].channelTelegramId, '-1002002');
});

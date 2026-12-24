const http = require('node:http');
const { URL } = require('node:url');
const { verifyTelegramInitData } = require('../lib/telegram-init-data');
const { TELEGRAM_TOKEN } = require('../config/env');
const { User, ConnectedChannel, ScheduledPost } = require('../src/models');

const PORT = Number(process.env.MINIAPP_API_PORT || process.env.PORT || 3001);
const ALLOWED_ORIGIN = process.env.MINIAPP_ORIGIN || null;
const MAX_LIST_ITEMS = 100;

function sendJson(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        'content-type': 'application/json; charset=utf-8',
        'content-length': Buffer.byteLength(body),
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff'
    });
    res.end(body);
}

function applyCors(req, res) {
    const origin = req.headers.origin;
    if (origin && ALLOWED_ORIGIN && origin === ALLOWED_ORIGIN) {
        res.setHeader('access-control-allow-origin', ALLOWED_ORIGIN);
        res.setHeader('vary', 'Origin');
    }
    res.setHeader('access-control-allow-headers', 'authorization, content-type');
    res.setHeader('access-control-allow-methods', 'GET, OPTIONS');
}

function authenticate(req) {
    const authorization = req.headers.authorization || '';
    if (!authorization.startsWith('tma ')) {
        const error = new Error('Telegram Mini App authorization required');
        error.statusCode = 401;
        throw error;
    }
    let auth;
    try {
        auth = verifyTelegramInitData(authorization.slice(4), TELEGRAM_TOKEN);
    } catch (cause) {
        const error = new Error('Telegram Mini App authorization is invalid or expired');
        error.statusCode = 401;
        error.cause = cause;
        throw error;
    }
    if (!auth.user?.id) {
        const error = new Error('Telegram user is missing from initData');
        error.statusCode = 401;
        throw error;
    }
    return auth.user;
}

async function getOrCreateTelegramUser(telegramUser) {
    const [user] = await User.findOrCreate({
        where: { telegramId: String(telegramUser.id) },
        defaults: {
            firstName: telegramUser.first_name || null,
            username: telegramUser.username || null,
            language: telegramUser.language_code || 'en'
        }
    });
    const updates = {};
    if (user.firstName !== (telegramUser.first_name || null)) updates.firstName = telegramUser.first_name || null;
    if (user.username !== (telegramUser.username || null)) updates.username = telegramUser.username || null;
    if (telegramUser.language_code && user.language !== telegramUser.language_code) updates.language = telegramUser.language_code;
    if (Object.keys(updates).length) await user.update(updates);
    return user;
}

async function handleRequest(req, res) {
    applyCors(req, res);
    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
    }

    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/health') {
        return sendJson(res, 200, { ok: true, service: 'sullivan-miniapp-api' });
    }
    if (req.method !== 'GET') {
        return sendJson(res, 405, { error: 'method_not_allowed' });
    }

    try {
        const telegramUser = authenticate(req);
        const user = await getOrCreateTelegramUser(telegramUser);
        const ownerId = String(user.telegramId);

        if (url.pathname === '/api/me') {
            return sendJson(res, 200, {
                user: {
                    telegramId: ownerId,
                    firstName: user.firstName,
                    username: user.username,
                    language: user.language,
                    plan: user.statusPlan,
                    tokens: user.jetons,
                    planExpiresAt: user.planExpiresAt
                }
            });
        }

        if (url.pathname === '/api/channels') {
            const channels = await ConnectedChannel.findAll({
                where: { ownerTelegramId: ownerId },
                attributes: ['telegramChatId', 'name', 'username', 'canPost', 'createdAt'],
                order: [['createdAt', 'DESC']],
                limit: MAX_LIST_ITEMS
            });
            return sendJson(res, 200, { channels });
        }

        if (url.pathname === '/api/posts') {
            const posts = await ScheduledPost.findAll({
                where: { ownerTelegramId: ownerId },
                attributes: ['id', 'channelTelegramId', 'scheduledAt', 'status', 'createdAt'],
                order: [['scheduledAt', 'ASC']],
                limit: MAX_LIST_ITEMS
            });
            return sendJson(res, 200, { posts });
        }

        if (url.pathname === '/api/overview') {
            const [channelCount, scheduledCount] = await Promise.all([
                ConnectedChannel.count({ where: { ownerTelegramId: ownerId } }),
                ScheduledPost.count({ where: { ownerTelegramId: ownerId, status: 'scheduled' } })
            ]);
            return sendJson(res, 200, {
                plan: user.statusPlan,
                tokens: user.jetons,
                channelCount,
                scheduledCount
            });
        }

        return sendJson(res, 404, { error: 'not_found' });
    } catch (error) {
        const status = error.statusCode || 500;
        if (status === 500) console.error('Mini App API request failed:', error);
        return sendJson(res, status, {
            error: status === 401 ? 'unauthorized' : status === 500 ? 'internal_error' : 'request_failed'
        });
    }
}

function createApiServer() {
    return http.createServer((req, res) => {
        handleRequest(req, res).catch((error) => {
            console.error('Unhandled Mini App API error:', error);
            if (!res.headersSent) sendJson(res, 500, { error: 'internal_error' });
            else res.destroy();
        });
    });
}

if (require.main === module) {
    if (!TELEGRAM_TOKEN) throw new Error('TELEGRAM_TOKEN is required for Mini App API authentication');
    const { initializeDatabase } = require('../lib/database');
    initializeDatabase()
        .then(() => createApiServer().listen(PORT, '0.0.0.0', () => {
            console.log(`Sullivan Mini App API listening on port ${PORT}`);
        }))
        .catch((error) => {
            console.error('Mini App API startup failed:', error);
            process.exitCode = 1;
        });
}

module.exports = { createApiServer, handleRequest, authenticate };

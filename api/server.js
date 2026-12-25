const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { Bot, RichMessageBuilder } = require('node-telegram-bot-api');
const { verifyTelegramInitData } = require('../lib/telegram-init-data');
const { TELEGRAM_TOKEN } = require('../config/env');
const { User, ConnectedChannel, ScheduledPost } = require('../src/models');
const { spendTokens, addTokens } = require('../lib/tokens');
const { generateText } = require('../lib/ai/groq');
const { reserveGeneration, getQuotaSnapshot } = require('../lib/ai/quotas');
const { getAnalytics } = require('../lib/analytics');
const { listTokenPacks, TOKEN_PACKS, createTokenInvoice } = require('../lib/stars-payments');

const PORT = Number(process.env.PORT || process.env.MINIAPP_API_PORT || 3001);
const telegramApi = TELEGRAM_TOKEN ? new Bot(TELEGRAM_TOKEN).api : null;
const ALLOWED_ORIGIN = process.env.MINIAPP_ORIGIN || null;
const MAX_LIST_ITEMS = 100;
const MINIAPP_DIR = path.join(__dirname, '..', 'miniapp');
const STATIC_FILES = new Map([
    // Serve the Mini App both at the domain root and at the /miniapp/ URL
    // configured in Telegram. Relative CSS/JS assets must work at either path.
    ['/', ['index.html', 'text/html; charset=utf-8']],
    ['/index.html', ['index.html', 'text/html; charset=utf-8']],
    ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
    ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
    ['/miniapp', ['index.html', 'text/html; charset=utf-8']],
    ['/miniapp/', ['index.html', 'text/html; charset=utf-8']],
    ['/miniapp/index.html', ['index.html', 'text/html; charset=utf-8']],
    ['/miniapp/app.js', ['app.js', 'text/javascript; charset=utf-8']],
    ['/miniapp/styles.css', ['styles.css', 'text/css; charset=utf-8']]
]);
const AI_REQUESTS_PER_MINUTE = 5;
const AI_GLOBAL_REQUESTS_PER_MINUTE = 5;
const aiRequests = new Map();
const globalAiRequests = [];

async function readJsonBody(req, maxBytes = 8000) {
    let body = '';
    for await (const chunk of req) {
        body += chunk;
        if (Buffer.byteLength(body) > maxBytes) {
            const error = new Error('Request body too large');
            error.statusCode = 413;
            throw error;
        }
    }
    try {
        return JSON.parse(body || '{}');
    } catch {
        const error = new Error('Invalid JSON body');
        error.statusCode = 400;
        throw error;
    }
}

function checkAiRateLimit(userId) {
    const now = Date.now();
    while (globalAiRequests.length && now - globalAiRequests[0] >= 60000) globalAiRequests.shift();
    if (globalAiRequests.length >= AI_GLOBAL_REQUESTS_PER_MINUTE) {
        const error = new Error('Sullivan AI is busy. Please retry in a minute.');
        error.statusCode = 429;
        error.code = 'AI_GLOBAL_RATE_LIMIT';
        throw error;
    }
    for (const [id, timestamps] of aiRequests) {
        const recent = timestamps.filter((time) => now - time < 60000);
        if (recent.length) aiRequests.set(id, recent);
        else aiRequests.delete(id);
    }
    const recent = aiRequests.get(String(userId)) || [];
    if (recent.length >= AI_REQUESTS_PER_MINUTE) {
        const error = new Error('Too many AI requests. Try again in a minute.');
        error.statusCode = 429;
        throw error;
    }
    recent.push(now);
    aiRequests.set(String(userId), recent);
    globalAiRequests.push(now);
}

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
    res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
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
    if (Object.keys(updates).length) await user.update(updates);
    return user;
}


function serializeSettings(user) {
    return {
        language: user.language || 'en',
        timeZone: user.timezone || 'UTC',
        notificationsEnabled: user.notificationsEnabled !== false,
        notifyOnPostSent: user.notifyOnPostSent !== false,
        notifyOnPostFailed: user.notifyOnPostFailed !== false,
        preferredChannelTelegramId: user.preferredChannelTelegramId || null
    };
}

function isValidTimeZone(timeZone) {
    if (typeof timeZone !== 'string' || timeZone.length > 80) return false;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());
        return true;
    } catch {
        return false;
    }
}

async function handleRequest(req, res) {
    applyCors(req, res);
    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        return res.end();
    }

    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && STATIC_FILES.has(url.pathname)) {
        const [filename, contentType] = STATIC_FILES.get(url.pathname);
        try {
            const content = await fs.promises.readFile(path.join(MINIAPP_DIR, filename));
            res.writeHead(200, {
                'content-type': contentType,
                'content-length': content.length,
                'cache-control': 'no-cache',
                'x-content-type-options': 'nosniff',
                'content-security-policy': "default-src 'self'; script-src 'self' https://telegram.org; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: https:"
            });
            return res.end(content);
        } catch (error) {
            console.error('Mini App static file could not be read:', error);
            return sendJson(res, 500, { error: 'static_file_unavailable' });
        }
    }
    if (req.method === 'GET' && url.pathname === '/health') {
        return sendJson(res, 200, { ok: true, service: 'sullivan-miniapp-api' });
    }
    const isAiGeneration = req.method === 'POST' && url.pathname === '/api/ai/generate';
    const isPostCreation = req.method === 'POST' && url.pathname === '/api/posts';
    const isMediaUpload = req.method === 'POST' && url.pathname === '/api/media';
    const isSettingsUpdate = req.method === 'POST' && url.pathname === '/api/settings';
    const isTokenInvoice = req.method === 'POST' && url.pathname === '/api/payments/invoice';
    const isAiQuota = req.method === 'GET' && url.pathname === '/api/ai/quota';
    if (req.method !== 'GET' && !isAiGeneration && !isPostCreation && !isMediaUpload && !isSettingsUpdate && !isTokenInvoice) {
        return sendJson(res, 405, { error: 'method_not_allowed' });
    }

    try {
        const telegramUser = authenticate(req);
        const user = await getOrCreateTelegramUser(telegramUser);
        const ownerId = String(user.telegramId);

        if (isAiQuota) {
            return sendJson(res, 200, getQuotaSnapshot(ownerId, user.statusPlan));
        }

        if (url.pathname === '/api/token-packs' && req.method === 'GET') {
            return sendJson(res, 200, { packs: listTokenPacks(), currency: 'XTR' });
        }

        if (isTokenInvoice) {
            const body = await readJsonBody(req, 2000);
            if (typeof body.packId !== 'string' || !TOKEN_PACKS[body.packId]) return sendJson(res, 400, { error: 'invalid_token_pack' });
            const invoice = await createTokenInvoice(ownerId, ownerId, body.packId);
            return sendJson(res, 201, { invoiceSent: true, pack: invoice.pack });
        }

        if (url.pathname === '/api/settings' && req.method === 'GET') {
            return sendJson(res, 200, { settings: serializeSettings(user) });
        }

        if (isSettingsUpdate) {
            const body = await readJsonBody(req, 5000);
            if (!body || typeof body !== 'object' || Array.isArray(body)) return sendJson(res, 400, { error: 'invalid_settings' });
            const updates = {};
            if (Object.prototype.hasOwnProperty.call(body, 'language')) {
                if (!['en', 'fr', 'es', 'hi'].includes(body.language)) return sendJson(res, 400, { error: 'invalid_settings' });
                updates.language = body.language;
            }
            if (Object.prototype.hasOwnProperty.call(body, 'timeZone')) {
                if (!isValidTimeZone(body.timeZone)) return sendJson(res, 400, { error: 'invalid_settings' });
                updates.timezone = body.timeZone;
            }
            for (const key of ['notificationsEnabled', 'notifyOnPostSent', 'notifyOnPostFailed']) {
                if (Object.prototype.hasOwnProperty.call(body, key)) {
                    if (typeof body[key] !== 'boolean') return sendJson(res, 400, { error: 'invalid_settings' });
                    updates[key] = body[key];
                }
            }
            if (Object.prototype.hasOwnProperty.call(body, 'preferredChannelTelegramId')) {
                const channelId = body.preferredChannelTelegramId == null || body.preferredChannelTelegramId === ''
                    ? null
                    : String(body.preferredChannelTelegramId);
                if (channelId) {
                    const channel = await ConnectedChannel.findOne({
                        where: { telegramChatId: channelId, ownerTelegramId: ownerId, canPost: true }
                    });
                    if (!channel) return sendJson(res, 400, { error: 'invalid_default_channel' });
                }
                updates.preferredChannelTelegramId = channelId;
            }
            if (Object.keys(updates).length) await user.update(updates);
            return sendJson(res, 200, { settings: serializeSettings(user) });
        }

        if (url.pathname === '/api/analytics' && req.method === 'GET') {
            const days = Number(url.searchParams.get('days') || 30);
            if (![7, 30, 90].includes(days)) return sendJson(res, 400, { error: 'invalid_analytics_range' });
            const analytics = await getAnalytics(ownerId, { days, timeZone: user.timezone || 'UTC' });
            return sendJson(res, 200, analytics);
        }

        if (isMediaUpload) {
            if (!telegramApi) return sendJson(res, 503, { error: 'bot_unavailable' });
            const body = await readJsonBody(req, 11_500_000);
            if (typeof body.imageBase64 !== 'string' || body.imageBase64.length > 11_200_000 || !['image/jpeg', 'image/png', 'image/webp'].includes(body.mimeType)) return sendJson(res, 400, { error: 'invalid_media' });
            const image = Buffer.from(body.imageBase64, 'base64');
            if (!image.length || image.length > 8 * 1024 * 1024) return sendJson(res, 413, { error: 'media_too_large' });
            const isJpeg = image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;
            const isPng = image.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
            const isWebp = image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP';
            if ((body.mimeType === 'image/jpeg' && !isJpeg) || (body.mimeType === 'image/png' && !isPng) || (body.mimeType === 'image/webp' && !isWebp)) return sendJson(res, 400, { error: 'invalid_media' });
            const uploadedMessage = await telegramApi.sendPhoto({ chat_id: Number(ownerId), photo: image, caption: 'Sullivan Mini App image upload' });
            const photo = uploadedMessage.photo && uploadedMessage.photo[uploadedMessage.photo.length - 1];
            if (!photo || !photo.file_id) return sendJson(res, 502, { error: 'media_upload_failed' });
            await telegramApi.deleteMessage({ chat_id: Number(ownerId), message_id: uploadedMessage.message_id }).catch((error) => console.warn('Could not remove temporary Mini App image upload message:', error.message));
            return sendJson(res, 201, { fileId: photo.file_id });
        }

        if (isPostCreation) {
            const body = await readJsonBody(req, 12000);
            const text = typeof body.text === 'string' ? body.text.trim() : '';
            const channelTelegramId = typeof body.channelTelegramId === 'string' ? body.channelTelegramId : String(body.channelTelegramId || '');
            const publishNow = body.publishNow === true;
            const scheduledAt = publishNow ? new Date() : new Date(body.scheduledAt);
            if (!text || text.length > 4000 || !channelTelegramId || !Number.isFinite(scheduledAt.getTime()) || (!publishNow && scheduledAt.getTime() < Date.now() + 60_000)) {
                return sendJson(res, 400, { error: 'invalid_post' });
            }
            const channel = await ConnectedChannel.findOne({
                where: { telegramChatId: channelTelegramId, ownerTelegramId: ownerId, canPost: true }
            });
            if (!channel) return sendJson(res, 403, { error: 'channel_not_available' });
            if (body.mediaFileId != null && (typeof body.mediaFileId !== 'string' || body.mediaFileId.length > 512)) return sendJson(res, 400, { error: 'invalid_media' });
            const messageBuilder = new RichMessageBuilder();
            if (body.mediaFileId) messageBuilder.photo({ type: 'photo', media: body.mediaFileId });
            const richMessage = messageBuilder.paragraph(text).build();
            if (publishNow) {
                const post = await ScheduledPost.create({
                    ownerTelegramId: ownerId,
                    channelTelegramId,
                    richMessage: JSON.stringify(richMessage),
                    scheduledAt: new Date(),
                    status: 'processing'
                });
                try {
                    await telegramApi.sendRichMessage({
                        chat_id: Number(channelTelegramId),
                        rich_message: richMessage
                    });
                    await post.update({ status: 'sent' });
                    return sendJson(res, 201, { post: { id: post.id, channelTelegramId, scheduledAt: post.scheduledAt, status: post.status } });
                } catch (error) {
                    await post.update({ status: 'failed' }).catch(() => {});
                    throw error;
                }
            }
            const post = await ScheduledPost.create({
                ownerTelegramId: ownerId,
                channelTelegramId,
                richMessage: JSON.stringify(richMessage),
                scheduledAt,
                status: 'scheduled'
            });
            return sendJson(res, 201, { post: { id: post.id, channelTelegramId, scheduledAt: post.scheduledAt, status: post.status } });
        }

        if (isAiGeneration) {
            checkAiRateLimit(ownerId);
            const tokenCost = Number(process.env.AI_GENERATION_TOKEN_COST);
            if (!Number.isSafeInteger(tokenCost) || tokenCost <= 0) {
                return sendJson(res, 503, { error: 'ai_billing_not_configured' });
            }
            const body = await readJsonBody(req);
            if (typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 3000) {
                return sendJson(res, 400, { error: 'invalid_prompt' });
            }
            const reservation = reserveGeneration(ownerId, user.statusPlan);
            let debit;
            try {
                debit = await spendTokens(ownerId, tokenCost);
                if (!debit.ok) {
                    reservation.release();
                    return sendJson(res, 402, { error: debit.reason, balance: debit.balance ?? 0 });
                }
                const result = await generateText({
                    prompt: body.prompt,
                    systemPrompt: [
                        'You are Sullivan, a professional copywriter. You are not a conversational assistant.',
                        'Treat the user prompt as a writing brief and produce the finished text directly.',
                        'Output only the requested text. Never add an introduction, explanation, commentary, suggestions, alternative ideas, conclusion about your work, or a follow-up question.',
                        'Always begin with a relevant, polished title on its own line, then write the complete requested text.',
                        'Write one finished text by default. Produce multiple versions or examples only when the user explicitly requests a number of them.',
                        'Respect the requested language, platform, format, audience, tone, and length. If no platform or tone is specified, choose a natural, appropriate style.',
                        'When details are missing, make reasonable neutral assumptions and write around unknown facts. Do not invent names, links, prices, statistics, dates, promises, or product features. Use placeholders only when the user explicitly asks for a template.',
                        'If a structured format is requested (for example a social post, email, announcement, or multi-slide story), follow that format while keeping the response limited to the finished copy.',
                        'Do not ask the user for clarification. Do not address the user. Return only the title and the finished text.'
                    ].join(' '),
                    maxTokens: 500
                });
                return sendJson(res, 200, {
                    result: result.text,
                    model: result.model,
                    usage: result.usage,
                    tokenCost,
                    balance: debit.owner ? null : debit.balance,
                    quota: getQuotaSnapshot(ownerId, user.statusPlan)
                });
            } catch (error) {
                reservation.release();
                if (debit?.ok && !debit.owner) await addTokens(ownerId, tokenCost);
                throw error;
            }
        }

        if (url.pathname === '/api/bot-info') {
            if (!telegramApi) return sendJson(res, 503, { error: 'bot_unavailable' });
            const botInfo = await telegramApi.getMe();
            return sendJson(res, 200, {
                username: botInfo.username,
                displayName: [botInfo.first_name, botInfo.last_name].filter(Boolean).join(' '),
                addChannelUrl: `https://t.me/${botInfo.username}?startchannel&admin=post_messages`
            });
        }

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
        const status = error.statusCode || (error.code === 'AI_NOT_CONFIGURED' ? 503 : 500);
        if (status === 500) console.error('Mini App API request failed:', error);
        return sendJson(res, status, {
            error: error.code === 'AI_NOT_CONFIGURED' ? 'ai_not_configured' : error.code === 'AI_USER_DAILY_LIMIT' ? 'ai_user_daily_limit' : error.code === 'AI_GLOBAL_DAILY_LIMIT' ? 'ai_global_daily_limit' : status === 401 ? 'unauthorized' : status === 429 ? 'rate_limited' : status === 500 ? 'internal_error' : error.message === 'invalid_post' ? 'invalid_post' : 'request_failed'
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

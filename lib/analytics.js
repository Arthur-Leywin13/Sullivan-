'use strict';

const { Op } = require('sequelize');
const { ScheduledPost, ConnectedChannel, sequelize } = require('../src/models');

function localDateKey(date, timeZone) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(date);
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
}

function buildDailyActivity(posts, days, timeZone, now = new Date()) {
    const points = [];
    const counts = new Map();
    for (const post of posts) {
        if (post.status !== 'sent') continue;
        const key = localDateKey(post.updatedAt || post.createdAt, timeZone);
        counts.set(key, (counts.get(key) || 0) + 1);
    }
    const [year, month, day] = localDateKey(now, timeZone).split('-').map(Number);
    for (let offset = days - 1; offset >= 0; offset -= 1) {
        const date = new Date(Date.UTC(year, month - 1, day - offset));
        const key = date.toISOString().slice(0, 10);
        points.push({ date: key, sent: counts.get(key) || 0 });
    }
    return points;
}

async function getAnalytics(ownerTelegramId, options = {}) {
    const days = [7, 30, 90].includes(Number(options.days)) ? Number(options.days) : 30;
    const timeZone = options.timeZone || 'UTC';
    // Validate the timezone before it reaches Intl or a date aggregation.
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date());

    const [statusRows, channelRows, channels, recentPosts] = await Promise.all([
        ScheduledPost.findAll({
            where: { ownerTelegramId: String(ownerTelegramId) },
            attributes: ['status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
            group: ['status'],
            raw: true
        }),
        ScheduledPost.findAll({
            where: { ownerTelegramId: String(ownerTelegramId) },
            attributes: ['channelTelegramId', 'status', [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
            group: ['channelTelegramId', 'status'],
            raw: true
        }),
        ConnectedChannel.findAll({
            where: { ownerTelegramId: String(ownerTelegramId) },
            attributes: ['telegramChatId', 'name', 'username'],
            raw: true
        }),
        ScheduledPost.findAll({
            where: {
                ownerTelegramId: String(ownerTelegramId),
                updatedAt: { [Op.gte]: new Date(Date.now() - days * 24 * 60 * 60 * 1000) }
            },
            attributes: ['status', 'createdAt', 'updatedAt'],
            order: [['updatedAt', 'ASC']],
            limit: 5000,
            raw: true
        })
    ]);

    const totals = { total: 0, sent: 0, scheduled: 0, failed: 0, processing: 0, cancelled: 0, other: 0 };
    for (const row of statusRows) {
        const count = Number(row.count) || 0;
        totals.total += count;
        if (Object.prototype.hasOwnProperty.call(totals, row.status)) totals[row.status] += count;
        else totals.other += count;
    }

    const channelNames = new Map(channels.map((channel) => [String(channel.telegramChatId), channel]));
    const byChannel = new Map();
    for (const row of channelRows) {
        const id = String(row.channelTelegramId);
        if (!byChannel.has(id)) byChannel.set(id, { channelTelegramId: id, name: channelNames.get(id)?.name || id, sent: 0, scheduled: 0, failed: 0, total: 0 });
        const item = byChannel.get(id);
        const count = Number(row.count) || 0;
        item.total += count;
        if (['sent', 'scheduled', 'failed'].includes(row.status)) item[row.status] += count;
    }

    return {
        rangeDays: days,
        timeZone,
        totals,
        channels: Array.from(byChannel.values()).sort((a, b) => b.total - a.total),
        activity: buildDailyActivity(recentPosts, days, timeZone)
    };
}

module.exports = { getAnalytics, buildDailyActivity, localDateKey };

'use strict';

const DAILY_LIMITS = Object.freeze({
    FREE: 2,
    PRO: 5,
    BUSINESS: 10
});
const GLOBAL_DAILY_LIMIT = 80;
const WINDOW_MS = 24 * 60 * 60 * 1000;
let dayKey = new Date().toISOString().slice(0, 10);
let globalUsed = 0;
const userUsage = new Map();

function resetIfNewDay(now = new Date()) {
    const currentDay = now.toISOString().slice(0, 10);
    if (currentDay !== dayKey) {
        dayKey = currentDay;
        globalUsed = 0;
        userUsage.clear();
    }
}

function getDailyLimit(plan) {
    return DAILY_LIMITS[String(plan || 'FREE').toUpperCase()] ?? DAILY_LIMITS.FREE;
}

function reserveGeneration(userId, plan, now = new Date()) {
    resetIfNewDay(now);
    const id = String(userId);
    const limit = getDailyLimit(plan);
    const current = userUsage.get(id) || 0;

    if (current >= limit) {
        const error = new Error('Daily AI generation limit reached for your plan.');
        error.code = 'AI_USER_DAILY_LIMIT';
        error.statusCode = 429;
        throw error;
    }
    if (globalUsed >= GLOBAL_DAILY_LIMIT) {
        const error = new Error('Sullivan has reached its daily AI capacity. Please try again tomorrow.');
        error.code = 'AI_GLOBAL_DAILY_LIMIT';
        error.statusCode = 429;
        throw error;
    }

    userUsage.set(id, current + 1);
    globalUsed += 1;
    let released = false;
    return {
        userRemaining: Math.max(0, limit - current - 1),
        globalRemaining: Math.max(0, GLOBAL_DAILY_LIMIT - globalUsed),
        release() {
            if (released) return;
            released = true;
            const latest = userUsage.get(id) || 0;
            if (latest <= 1) userUsage.delete(id);
            else userUsage.set(id, latest - 1);
            globalUsed = Math.max(0, globalUsed - 1);
        }
    };
}

function getQuotaSnapshot(userId, plan, now = new Date()) {
    resetIfNewDay(now);
    const limit = getDailyLimit(plan);
    const used = userUsage.get(String(userId)) || 0;
    return {
        dailyLimit: limit,
        used,
        remaining: Math.max(0, limit - used),
        globalDailyLimit: GLOBAL_DAILY_LIMIT,
        globalRemaining: Math.max(0, GLOBAL_DAILY_LIMIT - globalUsed),
        resetsAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString()
    };
}

module.exports = {
    DAILY_LIMITS,
    GLOBAL_DAILY_LIMIT,
    getDailyLimit,
    reserveGeneration,
    getQuotaSnapshot
};

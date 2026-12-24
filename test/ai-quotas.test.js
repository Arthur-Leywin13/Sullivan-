'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { getDailyLimit, reserveGeneration, getQuotaSnapshot, GLOBAL_DAILY_LIMIT } = require('../lib/ai/quotas');

test('uses the proposed per-plan daily generation limits', () => {
    assert.equal(getDailyLimit('FREE'), 2);
    assert.equal(getDailyLimit('PRO'), 5);
    assert.equal(getDailyLimit('BUSINESS'), 10);
    assert.equal(getDailyLimit('unknown'), 2);
});

test('enforces and releases a per-user reservation', () => {
    const now = new Date('2026-12-23T12:00:00.000Z');
    const first = reserveGeneration('user-a', 'FREE', now);
    const second = reserveGeneration('user-a', 'FREE', now);
    assert.equal(getQuotaSnapshot('user-a', 'FREE', now).remaining, 0);
    assert.throws(() => reserveGeneration('user-a', 'FREE', now), (error) => error.code === 'AI_USER_DAILY_LIMIT');
    first.release();
    assert.equal(getQuotaSnapshot('user-a', 'FREE', now).remaining, 1);
    second.release();
    assert.equal(getQuotaSnapshot('user-a', 'FREE', now).remaining, 2);
});

test('enforces the shared daily Sullivan capacity', () => {
    const now = new Date('2026-12-24T12:00:00.000Z');
    const reservations = [];
    for (let index = 0; index < GLOBAL_DAILY_LIMIT; index += 1) {
        reservations.push(reserveGeneration('business-' + index, 'BUSINESS', now));
    }
    assert.throws(() => reserveGeneration('last-user', 'BUSINESS', now), (error) => error.code === 'AI_GLOBAL_DAILY_LIMIT');
    reservations[0].release();
    assert.equal(getQuotaSnapshot('last-user', 'BUSINESS', now).globalRemaining, 1);
});

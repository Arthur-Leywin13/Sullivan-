'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { localDateKey, buildDailyActivity } = require('../lib/analytics');

test('formats analytics dates in the requested timezone', () => {
    assert.equal(localDateKey(new Date('2026-12-24T04:30:00.000Z'), 'America/Port-au-Prince'), '2026-12-23');
    assert.equal(localDateKey(new Date('2026-12-24T05:30:00.000Z'), 'America/Port-au-Prince'), '2026-12-24');
});

test('builds a continuous daily sent-post series with zero-value days', () => {
    const now = new Date('2026-12-24T17:00:00.000Z');
    const posts = [
        { status: 'sent', updatedAt: new Date('2026-12-24T15:00:00.000Z') },
        { status: 'sent', updatedAt: new Date('2026-12-22T15:00:00.000Z') },
        { status: 'failed', updatedAt: new Date('2026-12-23T15:00:00.000Z') }
    ];
    const result = buildDailyActivity(posts, 7, 'America/Port-au-Prince', now);
    assert.equal(result.length, 7);
    assert.deepEqual(result.map((point) => point.sent), [0, 0, 0, 0, 1, 0, 1]);
    assert.equal(result[6].date, '2026-12-24');
});

test('rejects invalid timezones rather than silently using server time', () => {
    assert.throws(() => localDateKey(new Date(), 'Not/A-Timezone'), RangeError);
});

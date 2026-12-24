const test = require('node:test');
const assert = require('node:assert/strict');
const { claimScheduledPost } = require('../lib/scheduled-posts');

test('claims a scheduled post with one conditional status update', async () => {
    let received;
    const model = {
        async update(values, options) {
            received = { values, options };
            return [1];
        }
    };

    assert.equal(await claimScheduledPost(17, model), true);
    assert.deepEqual(received, {
        values: { status: 'processing' },
        options: { where: { id: 17, status: 'scheduled' } }
    });
});

test('does not claim a post already claimed by another worker', async () => {
    const model = {
        async update() {
            return [0];
        }
    };

    assert.equal(await claimScheduledPost(17, model), false);
});

test('allows only one worker to claim the same post', async () => {
    let status = 'scheduled';
    const model = {
        async update(values, options) {
            if (status !== options.where.status) return [0];
            status = values.status;
            return [1];
        }
    };

    const results = await Promise.all([
        claimScheduledPost(17, model),
        claimScheduledPost(17, model)
    ]);

    assert.deepEqual(results.sort(), [false, true]);
    assert.equal(status, 'processing');
});

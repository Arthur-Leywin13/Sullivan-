'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { TOKEN_PACKS, listTokenPacks } = require('../lib/stars-payments');

test('exposes the four approved Telegram Stars token packs', () => {
    assert.deepEqual(listTokenPacks().map(({ id, stars, tokens }) => [id, stars, tokens]), [
        ['starter', 50, 300],
        ['standard', 100, 700],
        ['premium', 250, 2000],
        ['ultimate', 500, 4500]
    ]);
    assert.equal(TOKEN_PACKS.premium.name, 'Premium');
});

test('does not define unsupported token packs', () => {
    assert.equal(TOKEN_PACKS.monthly, undefined);
    assert.equal(TOKEN_PACKS.pro, undefined);
});

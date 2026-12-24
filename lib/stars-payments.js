'use strict';

const crypto = require('node:crypto');
const { TELEGRAM_TOKEN } = require('../config/env');
const { User, StarsPayment, sequelize } = require('../src/models');

const TOKEN_PACKS = Object.freeze({
    starter: Object.freeze({ id: 'starter', name: 'Starter', stars: 50, tokens: 300 }),
    standard: Object.freeze({ id: 'standard', name: 'Standard', stars: 100, tokens: 700 }),
    premium: Object.freeze({ id: 'premium', name: 'Premium', stars: 250, tokens: 2000 }),
    ultimate: Object.freeze({ id: 'ultimate', name: 'Ultimate', stars: 500, tokens: 4500 })
});

async function telegramRequest(method, parameters) {
    if (!TELEGRAM_TOKEN) throw new Error('TELEGRAM_TOKEN is not configured');
    const response = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/${method}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(parameters)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
        const error = new Error(result.description || `Telegram ${method} failed`);
        error.code = 'TELEGRAM_API_ERROR';
        throw error;
    }
    return result.result;
}

function listTokenPacks() {
    return Object.values(TOKEN_PACKS).map(({ id, name, stars, tokens }) => ({ id, name, stars, tokens }));
}

async function createTokenInvoice(telegramUserId, chatId, packId) {
    const pack = TOKEN_PACKS[packId];
    if (!pack) {
        const error = new Error('Unknown token pack');
        error.code = 'INVALID_TOKEN_PACK';
        throw error;
    }
    const user = await User.findByPk(String(telegramUserId));
    if (!user) {
        const error = new Error('Sullivan account not found');
        error.code = 'USER_NOT_FOUND';
        throw error;
    }

    const payload = `st_${crypto.randomUUID()}`;
    const order = await StarsPayment.create({
        payload,
        ownerTelegramId: String(telegramUserId),
        packId: pack.id,
        stars: pack.stars,
        tokens: pack.tokens,
        currency: 'XTR',
        status: 'pending',
        expiresAt: new Date(Date.now() + 20 * 60 * 1000)
    });

    try {
        await telegramRequest('sendInvoice', {
            chat_id: chatId,
            title: `Sullivan ${pack.name} pack`,
            description: `${pack.tokens.toLocaleString('en-US')} Sullivan tokens. Tokens are added after Telegram confirms payment.`,
            payload: order.payload,
            provider_token: '',
            currency: 'XTR',
            prices: [{ label: `${pack.tokens} Sullivan tokens`, amount: pack.stars }]
        });
    } catch (error) {
        await order.update({ status: 'invoice_failed' });
        throw error;
    }

    return { payload: order.payload, pack };
}

async function answerPreCheckoutQuery(query) {
    const order = query?.invoice_payload
        ? await StarsPayment.findOne({ where: { payload: query.invoice_payload, status: 'pending' } })
        : null;
    const valid = Boolean(
        order
        && String(order.ownerTelegramId) === String(query.from?.id)
        && query.currency === 'XTR'
        && Number(query.total_amount) === order.stars
        && order.expiresAt.getTime() > Date.now()
    );
    await telegramRequest('answerPreCheckoutQuery', {
        pre_checkout_query_id: query.id,
        ok: valid,
        ...(!valid ? { error_message: 'This Sullivan token order is invalid or expired. Please create a new invoice.' } : {})
    });
}

async function deliverSuccessfulPayment(message) {
    const payment = message?.successful_payment;
    if (!payment || !message.from?.id) return { credited: false, reason: 'invalid_update' };

    const order = await StarsPayment.findOne({ where: { payload: payment.invoice_payload } });
    if (!order
        || String(order.ownerTelegramId) !== String(message.from.id)
        || payment.currency !== 'XTR'
        || Number(payment.total_amount) !== order.stars) {
        console.error('Rejected unmatched Telegram Stars payment update.');
        return { credited: false, reason: 'unmatched_payment' };
    }

    return sequelize.transaction(async (transaction) => {
        const [updated] = await StarsPayment.update({
            status: 'paid',
            telegramPaymentChargeId: payment.telegram_payment_charge_id,
            paidAt: new Date()
        }, {
            where: { id: order.id, status: 'pending' },
            transaction
        });
        if (updated !== 1) {
            return { credited: false, reason: 'already_processed' };
        }

        const [userUpdated] = await User.increment('jetons', {
            by: order.tokens,
            where: { telegramId: String(order.ownerTelegramId) },
            transaction
        });
        if (!userUpdated) throw new Error('Could not credit the paid Sullivan token order');

        return { credited: true, tokens: order.tokens, packId: order.packId };
    });
}

module.exports = {
    TOKEN_PACKS,
    listTokenPacks,
    createTokenInvoice,
    answerPreCheckoutQuery,
    deliverSuccessfulPayment
};

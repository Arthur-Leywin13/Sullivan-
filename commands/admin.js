const { User, Channel, ConnectedChannel } = require('../src/models');
const { OWNER_ID, OWNER_URL, NAME_BOT } = require('../config/env');
const { isOwnerId } = require('../lib/owner');
const { listRefundablePayments, refundStarsPayment } = require('../lib/stars-payments');
const {
    RichMessageBuilder,
    richMessageButton
} = require('node-telegram-bot-api');


function getActorId(ctx) {
    return ctx.from?.id || ctx.message?.from?.id;
}


function isOwner(ctx) {
    return isOwnerId(getActorId(ctx));
}


function commandArgs(ctx) {
    const text = ctx.message?.text || '';
    return text.trim().split(/\s+/).slice(1);
}


async function findTarget(identifier) {
    const clean = String(identifier).replace(/^@/, '');
    if (/^\d+$/.test(clean)) {
        return User.findByPk(clean);
    }
    return User.findOne({ where: { username: clean } });
}


function addDuration(date, quantity, unit) {
    if (!Number.isInteger(quantity) || quantity < 1) return null;
    const base = date && date > new Date() ? new Date(date) : new Date();

    if (unit === 'day') base.setDate(base.getDate() + quantity);
    else if (unit === 'month') base.setMonth(base.getMonth() + quantity);
    else if (unit === 'year') base.setFullYear(base.getFullYear() + quantity);
    else return null;

    return base;
}


async function help(ctx) {
    const richMessage = new RichMessageBuilder()
        .heading(`˹ ᴄᴏᴍᴍᴀɴᴅs • ${NAME_BOT} ˼`, 2)
        .divider()
        .paragraph('/start — ᴏᴘᴇɴ ᴛʜᴇ ʙᴏᴛ')
        .paragraph('/help — sʜᴏᴡ ᴄᴏᴍᴍᴀɴᴅs')
        .paragraph('/support — ᴄᴏɴᴛᴀᴄᴛ sᴜᴘᴘᴏʀᴛ')
        .paragraph('/referral — ɢᴇᴛ ʏᴏᴜʀ ʀᴇғᴇʀʀᴀʟ ʟɪɴᴋ')
        .paragraph('/add_channel — ᴄᴏɴɴᴇᴄᴛ ᴀ ᴛᴇʟᴇɢʀᴀᴍ ᴄʜᴀɴɴᴇʟ')
        .paragraph('/tarifs — ᴠɪᴇᴡ ᴘʟᴀɴs')
        .divider()
        .paragraph('ᴜsᴇ ᴍʏ ᴘʀᴏғɪʟᴇ, ᴍʏ ᴅᴀsʜʙᴏᴀʀᴅ, ᴍᴀᴋᴇ ᴘᴏsᴛ ᴀɴᴅ ᴘʀɪᴄɪɴɢ ғʀᴏᴍ ᴛʜᴇ ᴋᴇʏʙᴏᴀʀᴅ.')
        .buttons([
            richMessageButton('˹ sᴜᴘᴘᴏʀᴛ ˼', { url: OWNER_URL, style: 'primary' })
        ], 'center')
        .build();

    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: richMessage
    });
}


async function support(ctx) {
    const richMessage = new RichMessageBuilder()
        .heading('˹ sᴜᴘᴘᴏʀᴛ ˼', 2)
        .divider()
        .paragraph('ɴᴇᴇᴅ ʜᴇʟᴘ ᴡɪᴛʜ ᴛʜᴇ ʙᴏᴛ, ᴘʟᴀɴs ᴏʀ ᴄʜᴀɴɴᴇʟs?')
        .paragraph('ᴄᴏɴᴛᴀᴄᴛ ᴛʜᴇ ᴏᴡɴᴇʀ ᴅɪʀᴇᴄᴛʟʏ.')
        .buttons([
            richMessageButton('˹ ᴄᴏɴᴛᴀᴄᴛ ᴏᴡɴᴇʀ ˼', { url: OWNER_URL, style: 'success' })
        ], 'center')
        .build();

    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: richMessage
    });
}


async function adminStats(ctx) {
    if (!isOwner(ctx)) {
        await ctx.reply({ text: 'Owner only.' });
        return;
    }

    const [users, requiredChannels, connectedChannels] = await Promise.all([
        User.count(),
        Channel.count(),
        ConnectedChannel.count()
    ]);

    await ctx.reply({
        text: [
            '˹ ᴀᴅᴍɪɴ sᴛᴀᴛs ˼',
            '',
            `Users: ${users}`,
            `Required channels: ${requiredChannels}`,
            `Connected channels: ${connectedChannels}`
        ].join('\n')
    });
}


async function addPlan(ctx, planName) {
    if (!isOwner(ctx)) {
        await ctx.reply({ text: 'Owner only.' });
        return;
    }

    const [identifier, quantityText, unitRaw] = commandArgs(ctx);
    const unit = String(unitRaw || '').toLowerCase();
    const quantity = Number.parseInt(quantityText, 10);

    if (!identifier || !quantityText || !['day', 'days', 'month', 'months', 'year', 'years'].includes(unit)) {
        await ctx.reply({ text: `Usage: /add${planName.toLowerCase()} <@username|id> <number> <day|month|year>` });
        return;
    }

    const target = await findTarget(identifier);
    if (!target) {
        await ctx.reply({ text: 'User not found in the database.' });
        return;
    }

    const normalizedUnit = unit.endsWith('s') ? unit.slice(0, -1) : unit;
    const expiresAt = addDuration(target.planExpiresAt, quantity, normalizedUnit);
    if (!expiresAt) {
        await ctx.reply({ text: 'Invalid quantity or duration unit.' });
        return;
    }

    await target.update({
        statusPlan: planName,
        planExpiresAt: expiresAt,
        planExpiryReminderSentAt: null
    });
    await ctx.api.sendMessage({
        chat_id: Number(target.telegramId),
        text: [
            '˹ ᴀʙᴏɴɴᴇᴍᴇɴᴛ ˼',
            '',
            `${planName} plan activated.`,
            `Duration: ${quantity} ${normalizedUnit}${quantity > 1 ? 's' : ''}`,
            `Expires: ${expiresAt.toISOString()}`
        ].join('\n')
    }).catch((error) => {
        console.error('Could not notify subscription recipient:', error);
    });
    await ctx.reply({
        text: `˹ ${planName} ᴀᴅᴅᴇᴅ ˼\n\nUser: ${target.username ? '@' + target.username : target.telegramId}\nExpires: ${expiresAt.toISOString()}`
    });
}


async function removePlan(ctx) {
    if (!isOwner(ctx)) {
        await ctx.reply({ text: 'Owner only.' });
        return;
    }

    const [identifier] = commandArgs(ctx);
    if (!identifier) {
        await ctx.reply({ text: 'Usage: /removeplan <@username|id>' });
        return;
    }

    const target = await findTarget(identifier);
    if (!target) {
        await ctx.reply({ text: 'User not found in the database.' });
        return;
    }

    await target.update({ statusPlan: 'FREE', planExpiresAt: null });
    await ctx.api.sendMessage({
        chat_id: Number(target.telegramId),
        text: [
            '˹ ᴀʙᴏɴɴᴇᴍᴇɴᴛ ˼',
            '',
            'Your premium plan was removed.',
            'Your current plan is FREE.'
        ].join('\n')
    }).catch((error) => {
        console.error('Could not notify plan removal recipient:', error);
    });
    await ctx.reply({ text: `Plan removed. ${target.username ? '@' + target.username : target.telegramId} is now FREE.` });
}


async function owner(ctx) {
    const richMessage = new RichMessageBuilder()
        .heading('˹ ᴏᴡɴᴇʀ ˼', 2)
        .divider()
        .paragraph(`Owner ID: ${OWNER_ID}`)
        .paragraph(`${NAME_BOT}`)
        .buttons([
            richMessageButton('˹ ᴄᴏɴᴛᴀᴄᴛ ᴏᴡɴᴇʀ ˼', {
                url: OWNER_URL,
                style: 'success'
            })
        ], 'center')
        .build();

    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: richMessage
    });
}


async function refunds(ctx) {
    if (!isOwner(ctx)) {
        await ctx.reply({ text: 'Owner only.' });
        return;
    }

    const payments = await listRefundablePayments(10);
    if (!payments.length) {
        await ctx.reply({ text: 'No refundable Telegram Stars payments found.' });
        return;
    }

    const lines = payments.map((payment) => [
        `ID: ${payment.id}`,
        `User: ${payment.ownerTelegramId}`,
        `Pack: ${payment.packId} · ${payment.stars} ⭐ · ${payment.tokens} tokens`,
        `Paid: ${payment.paidAt ? new Date(payment.paidAt).toISOString() : 'unknown'}`
    ].join('\n'));
    await ctx.reply({ text: ['Recent refundable Stars payments:', '', ...lines].join('\n\n') });
}

async function refund(ctx) {
    if (!isOwner(ctx)) {
        await ctx.reply({ text: 'Owner only.' });
        return;
    }

    const [paymentId] = commandArgs(ctx);
    if (!paymentId) {
        await ctx.reply({ text: 'Usage: /refund <payment_id>\nUse /refunds to list refundable payments.' });
        return;
    }

    try {
        const result = await refundStarsPayment(paymentId);
        await ctx.reply({
            text: [
                'Telegram Stars refund completed.',
                `Payment: ${result.paymentId}`,
                `User: ${result.ownerTelegramId}`,
                `Refunded: ${result.stars} ⭐`,
                `Revoked: ${result.tokens} tokens`
            ].join('\n')
        });
        await ctx.api.sendMessage({
            chat_id: Number(result.ownerTelegramId),
            text: `Your Sullivan purchase of ${result.tokens} tokens (${result.stars} ⭐) has been refunded. The purchased tokens have been removed from your balance.`
        }).catch((error) => console.error('Could not notify refunded user:', error));
    } catch (error) {
        const messages = {
            PAYMENT_NOT_FOUND: 'Payment not found. Use /refunds to copy a valid payment ID.',
            PAYMENT_NOT_REFUNDABLE: 'This payment is not refundable or has already been refunded.',
            REFUND_ALREADY_PROCESSED: 'This payment is already being processed or has already been refunded.',
            INSUFFICIENT_UNSPENT_TOKENS: 'Refund blocked: the user’s current token balance is lower than the pack amount. No refund was requested.',
            TELEGRAM_API_ERROR: 'Telegram explicitly rejected the refund. The token balance was restored.',
            TELEGRAM_RESPONSE_UNCERTAIN: 'Telegram’s response was unclear. The payment is held for admin review; do not retry this refund yet.'
        };
        await ctx.reply({ text: messages[error.code] || 'Refund failed. No refund confirmation was received; check the payment status before retrying.' });
        if (!messages[error.code]) console.error('Telegram Stars refund failed:', error);
    }
}

async function addJetons(ctx) {
    if (!isOwner(ctx)) {
        await ctx.reply({ text: 'Owner only.' });
        return;
    }

    const [identifier, quantityText] = commandArgs(ctx);
    const quantity = Number.parseInt(quantityText, 10);

    if (!identifier || !Number.isInteger(quantity) || quantity < 1) {
        await ctx.reply({ text: 'Usage: /addjetons <@username|id> <number>' });
        return;
    }

    const target = await findTarget(identifier);
    if (!target) {
        await ctx.reply({ text: 'User not found in the database.' });
        return;
    }

    await target.update({ jetons: target.jetons + quantity });
    await ctx.reply({
        text: `˹ ᴛᴏᴋᴇɴs ᴀᴅᴅᴇᴅ ˼\n\nUser: ${target.username ? '@' + target.username : target.telegramId}\nAdded: ${quantity}\nBalance: ${target.jetons}`
    });
}


module.exports = {
    help,
    support,
    adminStats,
    addPlan,
    removePlan,
    owner,
    addJetons,
    refunds,
    refund
};

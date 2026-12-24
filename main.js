const { Bot } = require('node-telegram-bot-api');
const { run } = require('node-telegram-bot-api/node');
const { TELEGRAM_TOKEN, OWNER_ID } = require('./config/env');
const { initializeDatabase } = require('./lib/database');
const { createApiServer } = require('./api/server');
const { saveConnectedChannel, removeConnectedChannel } = require('./lib/channels-connected');
const { startScheduledPostRunner } = require('./lib/scheduled-posts');
const { startPlanNotificationRunner } = require('./lib/plan-notifications');
const { isOwnerId } = require('./lib/owner');
const { createTokenInvoice, answerPreCheckoutQuery, deliverSuccessfulPayment } = require('./lib/stars-payments');
const { User } = require('./src/models');
const {
    help,
    support: supportCommand,
    adminStats,
    addPlan,
    removePlan,
    owner,
    addJetons,
    refunds,
    refund
} = require('./commands/admin');
const {
    start,
    myProfile,
    about,
    developer,
    support: supportMenu,
    language,
    pricing,
    backToMain,
    topUp,
    myDashboard,
    addChannelCommand,
    setLanguage,
    referral,
    terms,
    paySupport
} = require('./commands/start');
const {
    makePost: startPost,
    scheduledPost,
    cancelPost,
    handleCallback,
    handleMessage
} = require('./commands/post');


if (!TELEGRAM_TOKEN) {
    throw new Error('TELEGRAM_TOKEN is missing in the environment');
}

if (!OWNER_ID || !/^\d+$/.test(String(OWNER_ID))) {
    throw new Error('OWNER_ID must be configured as your numeric Telegram user ID');
}

const bot = new Bot(TELEGRAM_TOKEN);

bot.command('start', (ctx) => start(ctx));
bot.command('add_channel', addChannelCommand);
bot.command('referral', (ctx) => referral(ctx, bot));
bot.command('help', help);
bot.command('support', supportCommand);
bot.command('adminstats', adminStats);
bot.command('addpro', (ctx) => addPlan(ctx, 'PRO'));
bot.command('addbusiness', (ctx) => addPlan(ctx, 'BUSINESS'));
bot.command('removeplan', removePlan);
bot.command('tarifs', (ctx) => pricing(ctx));
bot.command('owner', owner);
bot.command('addjetons', addJetons);
bot.command('refunds', refunds);
bot.command('refund', refund);
bot.hears('˹ ᴍʏ ᴘʀᴏғɪʟᴇ ˼', myProfile);
bot.hears('˹ ᴍᴀᴋᴇ ᴘᴏsᴛ ˼', startPost);
bot.hears('˹ ᴀʙᴏᴜᴛ ˼', about);
bot.hears('˹ ᴅᴇᴠᴇʟᴏᴘᴇʀ ˼', developer);
bot.hears('˹ sᴜᴘᴘᴏʀᴛ ˼', supportMenu);
bot.hears('˹ ʟᴀɴɢᴜᴀɢᴇ ˼', language);
bot.hears('˹ ᴘʀɪᴄɪɴɢ ˼', pricing);
bot.hears('˹ ᴘʀᴏ ˼', pricing);
bot.hears('˹ ʙᴜsɪɴᴇss ˼', pricing);
bot.hears('˹ ʙᴀᴄᴋ ˼', backToMain);
bot.hears('˹ ᴍʏ ᴅᴀsʜʙᴏᴀʀᴅ ˼', myDashboard);
bot.hears('˹ sᴄʜᴇᴅᴜʟᴇᴅ ᴘᴏsᴛ ˼', scheduledPost);
bot.hears('˹ ᴄᴀɴᴄᴇʟ ˼', cancelPost);
bot.hears('˹ ᴛᴏᴘ ᴜᴘ ˼', topUp);
bot.command('topup', topUp);
bot.command('terms', terms);
bot.command('paysupport', paySupport);

bot.on('callback_query', handleCallback);
bot.on('callback_query', async (ctx) => {
    if (ctx.callbackQuery?.data?.startsWith('language:')) return setLanguage(ctx);
    const packId = ctx.callbackQuery?.data?.startsWith('token_pack:') ? ctx.callbackQuery.data.slice('token_pack:'.length) : null;
    if (!packId) return;
    await ctx.answerCallbackQuery?.();
    try {
        const telegramUserId = ctx.callbackQuery.from.id;
        const chatId = ctx.callbackQuery.message?.chat?.id || telegramUserId;
        await createTokenInvoice(telegramUserId, chatId, packId);
    } catch (error) {
        console.error('Could not create Telegram Stars invoice:', error);
        await ctx.api.sendMessage({ chat_id: ctx.callbackQuery.from.id, text: 'Could not create that invoice. Please try again shortly.' }).catch(() => {});
    }
});
bot.use(async (ctx, next) => {
    const preCheckoutQuery = ctx.update?.pre_checkout_query;
    if (preCheckoutQuery) {
        try { await answerPreCheckoutQuery(preCheckoutQuery); }
        catch (error) { console.error('Could not answer Telegram Stars pre-checkout:', error); }
        return;
    }
    const paymentMessage = ctx.update?.message;
    if (paymentMessage?.successful_payment) {
        try {
            const result = await deliverSuccessfulPayment(paymentMessage);
            if (result.credited) {
                const user = await User.findByPk(String(paymentMessage.from.id));
                await ctx.api.sendMessage({ chat_id: paymentMessage.chat.id, text: `Payment confirmed! ${result.tokens.toLocaleString('en-US')} tokens have been added. Your balance is now ${user?.jetons ?? 'updated'}. ⭐` });
            }
        } catch (error) { console.error('Could not deliver Telegram Stars payment:', error); }
        return;
    }
    if (await handleMessage(ctx)) return;
    await next();
});

bot.on('my_chat_member', async (ctx) => {
    const update = ctx.update?.my_chat_member;
    if (!update?.chat) return;

    const oldStatus = update.old_chat_member?.status;
    const newStatus = update.new_chat_member?.status;
    const ownerTelegramId = update.from?.id;

    if (!ownerTelegramId) return;

    if (['member', 'administrator', 'creator'].includes(newStatus)) {
        const channel = await saveConnectedChannel(ownerTelegramId, update.chat, newStatus);
        if (channel?.limitReached) {
            if (isOwnerId(ownerTelegramId)) return;
            await ctx.api.sendMessage({
                chat_id: ownerTelegramId,
                text: '˹ ᴄʜᴀɴɴᴇʟ ʟɪᴍɪᴛ ˼\n\nYour PRO plan allows up to 5 connected channels. Disconnect a channel or upgrade to BUSINESS.'
            }).catch((error) => {
                console.error('Could not send channel limit notification:', error);
            });
            await ctx.api.leaveChat({ chat_id: update.chat.id }).catch((error) => {
                console.error('Could not leave channel after limit check:', error);
            });
            return;
        }
        if (!channel) return;

        await ctx.api.sendMessage({
            chat_id: ownerTelegramId,
            text: [
                '˹ ᴄʜᴀɴɴᴇʟ ᴄᴏɴɴᴇᴄᴛᴇᴅ ˼',
                `Name: ${channel.name}`,
                `ID: ${channel.telegramChatId}`,
                channel.username ? `Username: @${channel.username}` : 'Username: unavailable',
                'The bot can now be used with this channel if it has posting permissions.'
            ].join('\n')
        }).catch((error) => {
            console.error('Could not send channel connection notification:', error);
        });
        return;
    }

    if (['left', 'kicked'].includes(newStatus) && ['member', 'administrator', 'creator'].includes(oldStatus)) {
        await removeConnectedChannel(update.chat.id);
        await ctx.api.sendMessage({
            chat_id: ownerTelegramId,
            text: `˹ ᴄʜᴀɴɴᴇʟ ᴅɪsᴄᴏɴɴᴇᴄᴛᴇᴅ ˼\n${update.chat.title || update.chat.username || update.chat.id}`
        }).catch((error) => {
            console.error('Could not send channel disconnection notification:', error);
        });
    }
});

bot.catch((error) => {
    console.error('Bot error:', error);
});

async function launch() {
    // Bind the HTTP listener before SQLite initialization. Railway's healthcheck
    // can then reach /health even when a fresh persistent volume needs migrations.
    const apiServer = createApiServer();
    const port = Number(process.env.PORT || process.env.MINIAPP_API_PORT || 3001);
    await new Promise((resolve, reject) => {
        apiServer.once('error', reject);
        apiServer.listen(port, '0.0.0.0', resolve);
    });
    console.log(`Sullivan Mini App is listening on port ${port}`);

    try {
        await initializeDatabase();
        console.log('Sullivan database initialization completed');
    } catch (error) {
        console.error('Sullivan database initialization failed:', error);
        apiServer.close();
        throw error;
    }

    startScheduledPostRunner(bot.api);
    startPlanNotificationRunner(bot.api);
    await run(bot);
}

launch().catch((error) => {
    console.error('Bot startup failed:', error);
    process.exitCode = 1;
});

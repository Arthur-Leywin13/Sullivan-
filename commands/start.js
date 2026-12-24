const {
    ReplyKeyboardBuilder,
    RichMessageBuilder,
    richTableCell,
    richMessageButton,
    richCaption
} = require('node-telegram-bot-api');
const SubscribersJoin = require('./force_subscribers');
const { subscribers } = SubscribersJoin;
const { NAME_BOT, OWNER_URL, OFFICIAL_CHANNEL } = require('../config/env');
const { getOrCreateUser, getUserByTelegramId } = require('../lib/user');
const { applyReferral, getReferralStats } = require('../lib/referrals');
const { plans } = require('../config/pricing');
const { getConnectedChannels } = require('../lib/channels-connected');
const { t } = require('../lib/lang');
const path = require('node:path');
const { fromPath } = require('node-telegram-bot-api/node');


const mainKeyboard = new ReplyKeyboardBuilder()
    .text('˹ ᴍᴀᴋᴇ ᴘᴏsᴛ ˼')
    .text('˹ ᴍʏ ᴘʀᴏғɪʟᴇ ˼')
    .row()
    .text('˹ ᴀʙᴏᴜᴛ ˼')
    .text('˹ ᴅᴇᴠᴇʟᴏᴘᴇʀ ˼')
    .row()
    .text('˹ sᴜᴘᴘᴏʀᴛ ˼')
    .text('˹ ʟᴀɴɢᴜᴀɢᴇ ˼')
    .row()
    .text('˹ ᴘʀɪᴄɪɴɢ ˼')
    .text('˹ ᴍʏ ᴅᴀsʜʙᴏᴀʀᴅ ˼')
    .row()
    .text('˹ sᴄʜᴇᴅᴜʟᴇᴅ ᴘᴏsᴛ ˼')
    .text('˹ ᴛᴏᴘ ᴜᴘ ˼')
    .build({ resize_keyboard: true, is_persistent: false });

mainKeyboard.keyboard[0][0].style = 'success';
mainKeyboard.keyboard[0][1].style = 'primary';
mainKeyboard.keyboard[1][0].style = 'primary';
mainKeyboard.keyboard[1][1].style = 'success';
mainKeyboard.keyboard[2][0].style = 'primary';
mainKeyboard.keyboard[2][1].style = 'success';
mainKeyboard.keyboard[3][0].style = 'success';
mainKeyboard.keyboard[3][1].style = 'primary';
mainKeyboard.keyboard[4][0].style = 'primary';
mainKeyboard.keyboard[4][1].style = 'success';


const pricingKeyboard = new ReplyKeyboardBuilder()
    .text('˹ ᴘʀᴏ ˼')
    .text('˹ ʙᴜsɪɴᴇss ˼')
    .row()
    .text('˹ ʙᴀᴄᴋ ˼')
    .build({ resize_keyboard: true, is_persistent: true });

pricingKeyboard.keyboard[0][0].style = 'success';
pricingKeyboard.keyboard[0][1].style = 'primary';
pricingKeyboard.keyboard[1][0].style = 'primary';


async function buildProfileRichMessage(ctx, api, user) {
    const botInfo = await api.getMe();
    const referralLink = `https://t.me/${botInfo.username}?start=ref_${user.telegramId}`;
    const referralStats = await getReferralStats(user.telegramId);
    const username = user.username ? `@${user.username}` : 'No username';
    const displayName = ctx.from?.first_name
        || ctx.message?.from?.first_name
        || 'User';

    let profilePhoto = null;
    try {
        const photos = await api.getUserProfilePhotos({
            user_id: Number(user.telegramId),
            limit: 1
        });
        profilePhoto = photos.photos?.[0]?.[0]?.file_id || null;
    } catch (error) {
        console.error('Could not load profile photo:', error);
    }

    const message = new RichMessageBuilder()
        .heading(`${NAME_BOT}`, 2)

    if (profilePhoto) {
        message.photo(
            { type: 'photo', media: profilePhoto }
        );
    }

    message
        .heading(displayName, 3)
        .table([
            [richTableCell('ᴜsᴇʀɴᴀᴍᴇ'), richTableCell(username)],
            [richTableCell('ɪᴅ'), richTableCell(String(user.telegramId))],
            [richTableCell('Tᴏᴋᴇɴs'), richTableCell(`₹ ${String(user.jetons)}`)],
            [richTableCell('Pʟᴀɴ'), richTableCell(user.statusPlan)],
            [richTableCell('Rᴇғᴇʀʀᴀʟs'), richTableCell(String(referralStats.count))],
            [richTableCell('Rᴇғᴇʀʀᴀʟ ᴛᴏᴋᴇɴs'), richTableCell(String(referralStats.totalEarned))],
            [richTableCell('Rᴇғᴇʀʀᴀʟ Lɪɴᴋ'), richTableCell(referralLink)]
        ], { is_bordered: true, is_striped: true })
        .buttons([
            richMessageButton('˹ ᴄᴏᴘʏ ʀᴇғᴇʀʀᴀʟ ʟɪɴᴋ ˼', {
                copy_text: { text: referralLink },
                style: 'primary'
            })
        ], 'center');

    return message.build();
}


async function sendProfile(ctx, api) {
    const telegramUser = ctx.from || ctx.message?.from;
    if (!telegramUser?.id) return;

    const user = await getUserByTelegramId(telegramUser.id);
    if (!user) {
        await ctx.reply({ text: 'Profile not found.', reply_markup: mainKeyboard });
        return;
    }

    await api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: await buildProfileRichMessage(ctx, api, user),
        reply_markup: mainKeyboard
    });
}


async function sendReferralNotification(api, referrerId, referredTelegramUser) {
    let profilePhoto = null;

    try {
        const photos = await api.getUserProfilePhotos({
            user_id: Number(referredTelegramUser.id),
            limit: 1
        });
        profilePhoto = photos.photos?.[0]?.[0]?.file_id || null;
    } catch (error) {
        console.error('Could not load referred user profile photo:', error);
    }

    const username = referredTelegramUser.username
        ? `@${referredTelegramUser.username}`
        : 'ɴᴏ ᴜsᴇʀɴᴀᴍᴇ';
    const referredUserUrl = referredTelegramUser.username
        ? `https://t.me/${referredTelegramUser.username}`
        : `tg://user?id=${referredTelegramUser.id}`;

    const notification = new RichMessageBuilder()
        .heading('˹ ɴᴇᴡ ʀᴇғᴇʀʀᴀʟ ˼', 2)
        .divider();

    if (profilePhoto) {
        notification.photo({ type: 'photo', media: profilePhoto });
    }

    notification
        .table([
            [richTableCell('ɴᴇᴡ ᴜsᴇʀ'), richTableCell(referredTelegramUser.first_name || 'ᴜsᴇʀ')],
            [richTableCell('ᴜsᴇʀɴᴀᴍᴇ'), richTableCell(username)],
            [richTableCell('ɪᴅ'), richTableCell(String(referredTelegramUser.id))],
            [richTableCell('ᴛᴏᴋᴇɴs'), richTableCell('+30')]
        ], { is_bordered: true, is_striped: true })
        .buttons([
            richMessageButton('˹ ᴠɪᴇᴡ ᴜsᴇʀ ˼', {
                url: referredUserUrl,
                style: 'primary'
            })
        ], 'center');

    try {
        await api.sendRichMessage({
            chat_id: Number(referrerId),
            rich_message: notification.build()
        });
    } catch (error) {
        console.error('Could not notify referrer:', error);
    }
}


async function start(ctx) {
    const telegramUser = ctx.from || ctx.message?.from;
    if (!telegramUser?.id) {
        await SubscribersJoin(ctx);
        return;
    }

    let user = await getOrCreateUser(telegramUser);
    const text = ctx.message?.text || '';
    const payload = text.match(/^\/start(?:@\S+)?(?:\s+(.+))?$/)?.[1]?.trim()
        || (typeof ctx.match === 'string' ? ctx.match : '');
    const referralCode = payload?.startsWith('ref_') ? payload.slice(4) : payload;

    if (referralCode && !user.referredById) {
        const referral = await applyReferral(telegramUser.id, referralCode);
        if (referral) {
            await sendReferralNotification(ctx.api, referral.referrerId, telegramUser);
        }
        user = await getUserByTelegramId(telegramUser.id);
    }

    let subscription;
    try {
        subscription = await subscribers(ctx);
    } catch (error) {
        console.error('Subscription check failed:', error);
        await SubscribersJoin(ctx);
        return;
    }

    if (!subscription.allowed) {
        await SubscribersJoin(ctx);
        return;
    }

    const startImage = await fromPath(path.join(__dirname, '..', 'assets', 'start.jpg'));
    const welcomeMessage = new RichMessageBuilder()
        .blockquote(
            new RichMessageBuilder()
                .heading(`${NAME_BOT}`, 4)
                .photo(
                    { type: 'photo', media: startImage },
                    richCaption('ᴄʀᴇᴀᴛᴇ ʙᴇᴀᴜᴛɪғᴜʟ ʀɪᴄʜ ᴘᴏsᴛs, ɢʀᴏᴡ ʏᴏᴜʀ ᴀᴜᴅɪᴇɴᴄᴇ ᴀɴᴅ ᴍᴀɴᴀɢᴇ ʏᴏᴜʀ ᴛᴇʟᴇɢʀᴀᴍ ᴄʜᴀɴɴᴇʟs.')
                )
        )
        .divider()
        .heading(`${NAME_BOT}`, 2)
        .paragraph('ᴡᴇʟᴄᴏᴍᴇ ᴛᴏ ᴛʜᴇ ʟᴇɢᴀᴄʏ ᴘᴏsᴛ ᴍᴀɴᴀɢᴇʀ ʙᴏᴛ! ᴛʜɪs ʙᴏᴛ ᴀʟʟᴏᴡs ʏᴏᴜ ᴛᴏ ᴄʀᴇᴀᴛᴇ ʀɪᴄʜ ᴘᴏsᴛs, ᴍᴀɴᴀɢᴇ ʏᴏᴜʀ ᴄʜᴀɴɴᴇʟs, ᴀɴᴅ ᴇᴀʀɴ ᴛᴏᴋᴇɴs ᴛʜʀᴏᴜɢʜ ʀᴇғᴇʀʀᴀʟs.')
        .divider()
        .blockquote(
            new RichMessageBuilder()
                .paragraph('• ᴄʀᴇᴀᴛᴇ ʀɪᴄʜ ᴘᴏsᴛs')
                .paragraph('• ᴍᴀɴᴀɢᴇ ᴄʜᴀɴɴᴇʟs ᴀɴᴅ ᴘʟᴀɴs')
                .paragraph('• ᴇᴀʀɴ ᴛᴏᴋᴇɴs ᴛʜʀᴏᴜɢʜ ʀᴇғᴇʀʀᴀʟs')
        )
        .buttons([
            richMessageButton('˹ ᴄʜᴀɴɴᴇʟ ᴏғғɪᴄɪᴀʟ ˼', {
                url: OFFICIAL_CHANNEL,
                style: 'success'
            }),
            richMessageButton('˹ sᴜᴘᴘᴏʀᴛ ˼', {
                url: OWNER_URL,
                style: 'primary'
            })
        ], 'center')
        .divider()
        .buttons([
            richMessageButton('˹ ᴄᴏɴᴛᴀᴄᴛ ˼', {
                url: OWNER_URL,
                style: 'primary'
            }),
            richMessageButton('˹ sʜᴀʀᴇ ˼', {
                url: `https://t.me/share/url?url=https://t.me/${(await ctx.api.getMe()).username}`,
                style: 'success'
            })
        ], 'center');

    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: welcomeMessage.build(),
        reply_markup: mainKeyboard
    });
}


async function myProfile(ctx) {
    await sendProfile(ctx, ctx.api);
}


async function makePost(ctx) {
    await ctx.reply({
        text: 'The Rich Post builder will be added here.',
        reply_markup: mainKeyboard
    });
}


async function about(ctx) {
    const techChannel = 'https://t.me/Legacy_Tech_Official';

    const richMessage = new RichMessageBuilder()
        .heading('ᴀʙᴏᴜᴛ ᴛʜᴇ ʙᴏᴛ', 2)
        .divider()
        .paragraph(`${NAME_BOT} ʜᴇʟᴘs ᴄʀᴇᴀᴛᴏʀs, ᴄʜᴀɴɴᴇʟs ᴀɴᴅ ᴄᴏᴍᴍᴜɴɪᴛɪᴇs ʙᴜɪʟᴅ ᴀɴᴅ ᴍᴀɴᴀɢᴇ ʀɪᴄʜ ᴛᴇʟᴇɢʀᴀᴍ ᴘᴏsᴛs.`)
        .details('˹ ᴘᴜʀᴘᴏsᴇ ˼', (details) => {
            details.paragraph('ᴄʀᴇᴀᴛᴇ ᴇɴɢᴀɢɪɴɢ ᴛᴇʟᴇɢʀᴀᴍ ᴄᴏɴᴛᴇɴᴛ, ᴏʀɢᴀɴɪᴢᴇ ᴄʜᴀɴɴᴇʟs ᴀɴᴅ ᴜsᴇ ᴀ ғʟᴇxɪʙʟᴇ ᴛᴏᴋᴇɴ-ʙᴀsᴇᴅ sʏsᴛᴇᴍ ғᴏʀ ʀɪᴄʜ ᴘᴜʙʟɪsʜɪɴɢ.');
        })
        .details('˹ ᴍᴀɪɴ ғᴇᴀᴛᴜʀᴇs ˼', (details) => {
            details.paragraph('• ʀɪᴄʜ ᴘᴏsᴛ ᴄʀᴇᴀᴛɪᴏɴ');
            details.paragraph('• ᴘʀᴏғɪʟᴇ ᴀɴᴅ ᴛᴏᴋᴇɴ ᴍᴀɴᴀɢᴇᴍᴇɴᴛ');
            details.paragraph('• ʀᴇғᴇʀʀᴀʟ ʀᴇᴡᴀʀᴅs');
            details.paragraph('• ʀᴇᴏᴜɪʀᴇᴅ ᴄʜᴀɴɴᴇʟ sᴜʙsᴄʀɪᴘᴛɪᴏɴs');
            details.paragraph('• ᴘʀᴏ ᴀɴᴅ ʙᴜsɪɴᴇss ᴘʟᴀɴs');
        })
        .details('˹ ʜᴏᴡ ɪᴛ ᴡᴏʀᴋs ˼', (details) => {
            details.paragraph('1. ᴊᴏɪɴ ᴛʜᴇ ʀᴇᴏᴜɪʀᴇᴅ ᴄʜᴀɴɴᴇʟs.');
            details.paragraph('2. ᴄʀᴇᴀᴛᴇ ᴏʀ ᴘʀᴇᴠɪᴇᴡ ᴀ ʀɪᴄʜ ᴘᴏsᴛ.');
            details.paragraph('3. ᴜsᴇ ᴛᴏᴋᴇɴs ᴛᴏ ᴘᴜʙʟɪsʜ ᴀᴄᴄᴏʀᴅɪɴɢ ᴛᴏ ʏᴏᴜʀ ᴘʟᴀɴ.');
            details.paragraph('4. ɪɴᴠɪᴛᴇ ᴜsᴇʀs ᴀɴᴅ ᴇᴀʀɴ ʀᴇғᴇʀʀᴀʟ ᴛᴏᴋᴇɴs.');
        })
        .table([
            [richTableCell('ғᴇᴀᴛᴜʀᴇ'), richTableCell('ɪɴᴄʟᴜᴅᴇᴅ')],
            [richTableCell('ʀɪᴄʜ ᴘᴏsᴛs'), richTableCell('ʏᴇs')],
            [richTableCell('ʀᴇғᴇʀʀᴀʟ sʏsᴛᴇᴍ'), richTableCell('ʏᴇs')],
            [richTableCell('sᴄʜᴇᴅᴜʟɪɴɢ'), richTableCell('ᴘʀᴏ / ʙᴜsɪɴᴇss')],
            [richTableCell('ᴍᴜʟᴛɪ-ᴄʜᴀɴɴᴇʟ'), richTableCell('ʙᴜsɪɴᴇss')]
        ], { is_bordered: true, is_striped: true })
        .buttons([
            richMessageButton('˹ sᴜᴘᴘᴏʀᴛ ˼', {
                url: OWNER_URL,
                style: 'success'
            }),
            richMessageButton('˹ ʟᴇɢᴀᴄʏ ᴛᴇᴄʜ ˼', {
                url: techChannel,
                style: 'primary'
            })
        ], 'center')
        .buttons([
            richMessageButton('˹ ᴏᴡɴᴇʀ ˼', {
                url: OWNER_URL,
                style: 'primary'
            })
        ], 'center')
        .build();

    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: richMessage,
        reply_markup: mainKeyboard
    });
}


async function developer(ctx) {
    const richMessage = new RichMessageBuilder()
        .heading('ᴅᴇᴠᴇʟᴏᴘᴇʀ', 2)
        .divider()
        .paragraph('Need help with the bot or have a project in mind?')
        .paragraph('Contact the developer directly.')
        .buttons([
            richMessageButton('Contact Developer', {
                url: OWNER_URL,
                style: 'primary'
            })
        ], 'center')
        .build();

    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: richMessage,
        reply_markup: mainKeyboard
    });
}


async function support(ctx) {
    const supportHelp = new RichMessageBuilder()
        .heading("SUPPORT")
        .divider()
        .paragraph("Contact the developer for help")
        .buttons([
            richMessageButton('Support', {
                url: OWNER_URL,
                style: 'primary'
            })
        ], 'center')
        .build();
    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: supportHelp,
        reply_markup: mainKeyboard
    });
}


async function language(ctx) {
    const telegramUser = ctx.from || ctx.message?.from;
    const keyboard = {
        inline_keyboard: [
            [
                { text: '˹ ᴇɴɢʟɪsʜ ˼', callback_data: 'language:en', style: 'success' },
                { text: '˹ ғʀᴀɴçᴀɪs ˼', callback_data: 'language:fr', style: 'primary' }
            ],
            [
                { text: '˹ ᴇsᴘᴀñᴏʟ ˼', callback_data: 'language:es', style: 'primary' },
                { text: '˹ ʜɪɴᴅɪ ˼', callback_data: 'language:hi', style: 'primary' }
            ]
        ]
    };

    await ctx.reply({
        text: t('en', 'chooseLanguage'),
        reply_markup: telegramUser?.id ? keyboard : mainKeyboard
    });
}


async function setLanguage(ctx) {
    const telegramUser = ctx.from || ctx.callbackQuery?.from;
    const languageCode = ctx.callbackQuery?.data?.split(':')[1];
    if (!telegramUser?.id || !languageCode) return;

    const user = await getUserByTelegramId(telegramUser.id);
    if (user) await user.update({ language: languageCode });

    await ctx.answerCallbackQuery?.({ text: t(languageCode, 'languageSelected') });
    await ctx.reply({
        text: t(languageCode, 'languageSelected'),
        reply_markup: mainKeyboard
    });
}


async function pricing(ctx) {
    const free = plans.FREE;
    const pro = plans.PRO;
    const business = plans.BUSINESS;

    const richMessage = new RichMessageBuilder()
        .heading('ᴘʀɪᴄɪɴɢ', 2)
        .divider()
        .table([
            [richTableCell('Plan'), richTableCell('Tokens'), richTableCell('Scheduling'), richTableCell('Multi-channel')],
            [richTableCell('FREE'), richTableCell(String(free.initialJetons)), richTableCell(free.scheduling ? 'Yes' : 'No'), richTableCell(free.multiChannel ? 'Yes' : 'No')],
            [richTableCell('PRO'), richTableCell(pro.initialJetons == null ? 'Upgrade plan' : String(pro.initialJetons)), richTableCell(pro.scheduling ? 'Yes' : 'No'), richTableCell(pro.multiChannel ? 'Yes' : 'No')],
            [richTableCell('BUSINESS'), richTableCell(business.initialJetons == null ? 'Upgrade plan' : String(business.initialJetons)), richTableCell(business.scheduling ? 'Yes' : 'No'), richTableCell(business.multiChannel ? 'Yes' : 'No')]
        ], { is_bordered: true, is_striped: true })
        .buttons([
            richMessageButton('Get Premium', {
                url: OWNER_URL,
                style: 'success'
            })
        ], 'center')
        .build();

    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: richMessage,
        reply_markup: pricingKeyboard
    });
}


async function backToMain(ctx) {
    await ctx.reply({
        text: 'Main menu',
        reply_markup: mainKeyboard
    });
}


async function topUp(ctx) {
    const richMessage = new RichMessageBuilder()
        .heading('˹ ᴛᴏᴘ ᴜᴘ ᴛᴏᴋᴇɴs ˼', 2)
        .divider()
        .paragraph('Choose a token pack. Payments are processed securely by Telegram Stars; tokens are credited only after Telegram confirms the payment.')
        .paragraph('50 ⭐ → 300 tokens · 100 ⭐ → 700 tokens')
        .paragraph('250 ⭐ → 2,000 tokens · 500 ⭐ → 4,500 tokens')
        .build();
    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: richMessage,
        reply_markup: {
            inline_keyboard: [
                [{ text: 'Starter · 300 tokens · 50 ⭐', callback_data: 'token_pack:starter' }],
                [{ text: 'Standard · 700 tokens · 100 ⭐', callback_data: 'token_pack:standard' }],
                [{ text: 'Premium · 2,000 tokens · 250 ⭐', callback_data: 'token_pack:premium' }],
                [{ text: 'Ultimate · 4,500 tokens · 500 ⭐', callback_data: 'token_pack:ultimate' }]
            ]
        }
    });
}


async function terms(ctx) {
    await ctx.reply({
        text: [
            'SULLIVAN — TOKEN PURCHASE TERMS',
            '',
            'Token packs are digital goods delivered to your Sullivan account after Telegram confirms a successful Stars payment.',
            'Prices are shown in Telegram Stars (XTR) before you confirm the purchase.',
            'Tokens are linked to the Telegram account that paid and cannot be transferred between accounts.',
            'Do not pay if the pack, price, or account shown in the invoice is incorrect.',
            'For a payment problem, missing tokens, or a refund request, use /paysupport. Refunds are handled in accordance with Telegram rules and applicable law.'
        ].join('\n')
    });
}

async function paySupport(ctx) {
    await ctx.reply({
        text: 'Need help with a Telegram Stars payment or missing tokens? Contact Sullivan support and include the payment date, pack, and Telegram payment receipt. Never send your Telegram login code or bot token.',
        reply_markup: {
            inline_keyboard: [[{ text: 'Contact Sullivan support', url: OWNER_URL }]]
        }
    });
}

async function myDashboard(ctx) {
    const telegramUser = ctx.from || ctx.message?.from;
    if (!telegramUser?.id) return;

    const channels = await getConnectedChannels(telegramUser.id);
    const botInfo = await ctx.api.getMe();
    const addChannelUrl = `https://t.me/${botInfo.username}?startchannel&admin=post_messages`;

    if (channels.length === 0) {
        const richMessage = new RichMessageBuilder()
            .heading(' ᴍʏ ᴅᴀsʜʙᴏᴀʀᴅ ', 2)
            .divider()
            .paragraph('ɴᴏ ᴄᴏɴɴᴇᴄᴛᴇᴅ ᴄʜᴀɴɴᴇʟs ʏᴇᴛ.')
            .paragraph('ᴀᴅᴅ ᴀ ᴄʜᴀɴɴᴇʟ ᴛᴏ sᴛᴀʀᴛ ᴘᴏsᴛɪɴɢ ᴡɪᴛʜ ᴛʜᴇ ʙᴏᴛ.')
            .buttons([
                richMessageButton('˹ ᴀᴅᴅ ᴄʜᴀɴɴᴇʟ ˼', {
                    url: addChannelUrl,
                    style: 'success'
                })
            ], 'center')
            .build();

        await ctx.api.sendRichMessage({
            chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
            rich_message: richMessage,
            reply_markup: mainKeyboard
        });
        return;
    }

    const richMessage = new RichMessageBuilder()
        .heading('˹ ᴍʏ ᴅᴀsʜʙᴏᴀʀᴅ ˼', 2)
        .divider()
        .paragraph('sᴇʟᴇᴄᴛ ᴀ ᴄᴏɴɴᴇᴄᴛᴇᴅ ᴄʜᴀɴɴᴇʟ.')
        .table([
            [richTableCell('ᴄᴏɴɴᴇᴄᴛᴇᴅ'), richTableCell(String(channels.length))]
        ], { is_bordered: true, is_striped: true })
        .build();

    const inlineKeyboard = channels.map((channel) => [{
        text: `˹ ${channel.username ? '@' + channel.username : channel.name} ˼`,
        callback_data: `dashboard_channel:${channel.telegramChatId}`,
        style: 'success'
    }]);
    inlineKeyboard.push([{
        text: '˹ ᴀᴅᴅ ᴄʜᴀɴɴᴇʟ ˼',
        url: addChannelUrl,
        style: 'primary'
    }]);

    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: richMessage,
        reply_markup: { inline_keyboard: inlineKeyboard }
    });
}


async function referral(ctx, bot) {
    const telegramUser = ctx.from || ctx.message?.from;
    if (!telegramUser?.id) return;

    await getOrCreateUser(telegramUser);
    const botInfo = await bot.api.getMe();
    const stats = await getReferralStats(telegramUser.id);
    const link = `https://t.me/${botInfo.username}?start=ref_${telegramUser.id}`;

    const richMessage = new RichMessageBuilder()
        .heading('˹ ʀᴇғᴇʀʀᴀʟ ᴘʀᴏɢʀᴀᴍ ˼', 2)
        .divider()
        .table([
            [richTableCell('ʟɪɴᴋ'), richTableCell(link)],
            [richTableCell('ʀᴇғᴇʀʀᴀʟs'), richTableCell(String(stats.count))],
            [richTableCell('ᴇᴀʀɴᴇᴅ'), richTableCell(`${stats.totalEarned} ᴛᴏᴋᴇɴs`)],
            [richTableCell('ʀᴇᴡᴀʀᴅ'), richTableCell('30 ʏᴏᴜ / 15 ʀᴇғᴇʀʀᴇᴅ')]
        ], { is_bordered: true, is_striped: true })
        .buttons([
            richMessageButton('˹ ᴄᴏᴘʏ ʀᴇғᴇʀʀᴀʟ ʟɪɴᴋ ˼', {
                copy_text: { text: link },
                style: 'success'
            })
        ], 'center')
        .build();

    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: richMessage,
        reply_markup: mainKeyboard
    });
}


async function addChannelCommand(ctx) {
    const telegramUser = ctx.from || ctx.message?.from;
    if (!telegramUser?.id) return;

    const botInfo = await ctx.api.getMe();
    const addChannelUrl = `https://t.me/${botInfo.username}?startchannel&admin=post_messages`;
    const message = new RichMessageBuilder()
        .heading('˹ ᴀᴅᴅ ᴄʜᴀɴɴᴇʟ ˼', 2)
        .divider()
        .paragraph('Select a Telegram channel, add Sullivan as an administrator, and grant permission to publish messages. The channel will appear in your dashboard after Telegram confirms the connection.')
        .buttons([
            richMessageButton('˹ ᴄᴏɴɴᴇᴄᴛ ᴄʜᴀɴɴᴇʟ ˼', {
                url: addChannelUrl,
                style: 'success'
            })
        ], 'center')
        .build();

    await ctx.api.sendRichMessage({
        chat_id: ctx.chat?.id || ctx.chat_id || ctx.message?.chat?.id,
        rich_message: message,
        reply_markup: mainKeyboard
    });
}


module.exports = {
    start,
    myProfile,
    makePost,
    about,
    developer,
    support,
    language,
    pricing,
    setLanguage,
    backToMain,
    topUp,
    myDashboard,
    addChannelCommand,
    terms,
    paySupport,
    referral,
    mainKeyboard,
    pricingKeyboard
};

const {
    RichMessageBuilder,
    richCaption,
    richTableCell,
    RichTextBuilder
} = require('node-telegram-bot-api');
const { fromPath } = require('node-telegram-bot-api/node');
const path = require('node:path');
const { channelRequired, OWNER_ID } = require('../config/env');


const SUBSCRIBERS_IMAGES_PATH = path.join(__dirname, '..', 'assets', 'subscribers.jpg');

function getUserId(ctx) {
    return ctx.from?.id
        || ctx.user?.id
        || ctx.message?.from?.id
        || ctx.callbackQuery?.from?.id
        || ctx.callback_query?.from?.id;
}

function getChatId(ctx) {
    return ctx.chat?.id
        || ctx.chat_id
        || ctx.message?.chat?.id
        || ctx.callbackQuery?.message?.chat?.id
        || ctx.callback_query?.message?.chat?.id;
}

function getChannelId(channel) {
    if (!channel?.href) return null;

    try {
        const url = new URL(channel.href);
        const username = url.pathname.split('/').filter(Boolean)[0];
        return username ? `@${username}` : null;
    } catch {
        return null;
    }
}

async function subscribers(ctx) {
    const userId = getUserId(ctx);
    if (!userId) return { allowed: false, missing: channelRequired };

    if (OWNER_ID != null && String(userId) === String(OWNER_ID)) {
        return { allowed: true, missing: [] };
    }

    const api = ctx.api || ctx.bot?.api;
    if (!api?.getChatMember) {
        throw new Error('Telegram API getChatMember is unavailable');
    }

    const missing = [];

    for (const channel of channelRequired) {
        const channelId = getChannelId(channel);
        if (!channelId) {
            missing.push(channel);
            continue;
        }

        try {
            const member = await api.getChatMember({
                chat_id: channelId,
                user_id: userId
            });

            const allowedStatuses = ['creator', 'administrator', 'member'];
            const isMember = allowedStatuses.includes(member.status)
                || (member.status === 'restricted' && member.is_member === true);

            if (!isMember) missing.push(channel);
        } catch {
            missing.push(channel);
        }
    }

    return { allowed: missing.length === 0, missing };
}

async function Subscribers_join(ctx) {
    const subscription = await subscribers(ctx);
    if (subscription.allowed) return subscription;

    const tableRows = [];
    for (let index = 0; index < channelRequired.length; index += 2) {
        tableRows.push(
            channelRequired.slice(index, index + 2).map((channel) =>
                richTableCell(
                    new RichTextBuilder()
                        .url(channel.name, channel.href)
                        .build()
                )
            )
        );
    }

    const inlineKeyboard = [];
    for (let index = 0; index < channelRequired.length;) {
        const isSingleRow = inlineKeyboard.length % 2 === 0;
        const rowSize = isSingleRow ? 1 : Math.min(2, channelRequired.length - index);

        inlineKeyboard.push(
            channelRequired.slice(index, index + rowSize).map((channel) => ({
                text: channel.name,
                url: channel.href,
                style: isSingleRow ? 'success' : 'primary'
            }))
        );

        index += rowSize;
    }

    const subscribersMessage = new RichMessageBuilder()
        .blockquote(
            new RichMessageBuilder()
                .heading("𝐋𝐄𝐆𝐀𝐂𝐘 𝐀𝐑𝐂𝐇𝐈𝐂𝐓𝐄𝐂𝐓𝐔𝐑𝐀𝐋 𝐒𝐈𝐆𝐍𝐒", 2)
                .photo(
                    { type: 'photo', media: await fromPath(SUBSCRIBERS_IMAGES_PATH), has_spoiler: true },
                    richCaption("ᴄʀᴇᴀᴛᴏʀ                                          ག ⃟𓆩Lɪᴛʜᴇ Dᴇᴠ𓆪 ⃟གག")
                )
        )
        .divider()
        .blockquote(
            new RichMessageBuilder()
                .heading("𝐋𝐄𝐆𝐀𝐂𝐘 𝐀𝐑𝐂𝐇𝐈𝐂𝐓𝐄𝐂𝐓𝐔𝐑𝐀𝐋 𝐒𝐈𝐆𝐍𝐒 💞", 3)
                .table(tableRows, {is_bordered: true, is_striped: true})
        )
        .divider()
        .blockquote(
            new RichMessageBuilder().paragraph("ᴜsᴇ /start ᴛᴏ ᴄʜᴇᴀᴄᴋ ʙᴏᴛ")
        )

    const api = ctx.api || ctx.bot?.api;
    await api.sendRichMessage({
        chat_id: getChatId(ctx),
        rich_message: subscribersMessage.build(),
        reply_markup: {
            inline_keyboard: inlineKeyboard
        }
    })

    return subscription;
}


module.exports = Subscribers_join;
module.exports.Subscribers_join = Subscribers_join;
module.exports.subscribers = subscribers;
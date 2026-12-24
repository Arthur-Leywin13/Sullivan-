const {
    ReplyKeyboardBuilder,
    RichMessageBuilder,
    richMessageButton,
    richTableCell,
    RichTextBuilder
} = require('node-telegram-bot-api');
const { InlineKeyboardBuilder } = require('node-telegram-bot-api');
const { getConnectedChannels } = require('../lib/channels-connected');
const { getOrCreateUser } = require('../lib/user');
const { getSession, createSession, updateSession, clearSession } = require('../lib/post-assistant');
const { costs } = require('../config/pricing');
const { spendTokens } = require('../lib/tokens');
const { ScheduledPost, ConnectedChannel } = require('../src/models');
const { isOwnerId } = require('../lib/owner');


const postKeyboard = new ReplyKeyboardBuilder()
    .text('˹ ᴍᴀᴋᴇ ᴘᴏsᴛ ˼')
    .text('˹ sᴄʜᴇᴅᴜʟᴇᴅ ᴘᴏsᴛ ˼')
    .row()
    .text('˹ ᴄᴀɴᴄᴇʟ ˼')
    .build({ resize_keyboard: true, is_persistent: false });


function mediaFromMessage(message) {
    if (message.photo?.length) {
        return { kind: 'photo', media: message.photo.at(-1).file_id };
    }
    if (message.video) {
        return { kind: 'video', media: message.video.file_id };
    }
    if (message.animation) {
        return { kind: 'gif', media: message.animation.file_id };
    }
    return null;
}


function callbackChatId(ctx) {
    return ctx.chat?.id
        || ctx.chat_id
        || ctx.message?.chat?.id
        || ctx.callbackQuery?.message?.chat?.id;
}


async function selectChannel(ctx) {
    const telegramUser = ctx.from || ctx.message?.from;
    if (!telegramUser?.id) return;

    const channels = await getConnectedChannels(telegramUser.id);
    if (!channels.length) {
        await ctx.reply({
            text: 'No connected channels. Use My Dashboard to add a channel.',
            reply_markup: postKeyboard
        });
        return;
    }

    const inlineKeyboard = channels.map((channel) => [{
        text: `˹ sᴇʟᴇᴄᴛ • ${channel.username ? '@' + channel.username : channel.name} ˼`,
        callback_data: `post_channel:${channel.telegramChatId}`,
        style: 'success'
    }]);

    await ctx.reply({
        text: '˹ sᴇʟᴇᴄᴛ ᴄʜᴀɴɴᴇʟ ˼\n\nᴄʜᴏᴏsᴇ ᴡʜᴇʀᴇ ᴛʜɪs ᴘᴏsᴛ sʜᴏᴜʟᴅ ʙᴇ ᴘᴜʙʟɪsʜᴇᴅ.',
        reply_markup: { inline_keyboard: inlineKeyboard }
    });
}


async function makePost(ctx) {
    const telegramUser = ctx.from || ctx.message?.from;
    if (!telegramUser?.id) return;

    const user = await getOrCreateUser(telegramUser);
    const channels = await getConnectedChannels(telegramUser.id);
    if (!channels.length) {
        await ctx.reply({
            text: 'No connected channels. Open My Dashboard and add a channel first.',
            reply_markup: postKeyboard
        });
        return;
    }

    createSession(telegramUser.id);
    await selectChannel(ctx);
}


async function askMediaType(ctx, plan) {
    const rows = [
        [
            { text: '˹ ᴘʜᴏᴛᴏ ˼', callback_data: 'post_media:photo', style: 'success' },
            { text: '˹ ᴠɪᴅᴇᴏ ˼', callback_data: 'post_media:video', style: 'primary' }
        ],
        [
            { text: '˹ ɢɪғ ˼', callback_data: 'post_media:gif', style: 'primary' }
        ]
    ];

    rows.push([
        { text: `˹ ᴄᴏʟʟᴀɢᴇ • ${costs.collage} ᴛᴏᴋᴇɴs ˼`, callback_data: 'post_media:collage', style: 'success' },
        { text: `˹ sʟɪᴅᴇsʜᴏᴡ • ${costs.slideshow} ᴛᴏᴋᴇɴs ˼`, callback_data: 'post_media:slideshow', style: 'success' }
    ]);

    await ctx.reply({
        text: [
            '˹ ᴘᴏsᴛ ᴀssɪsᴛᴀɴᴛ ˼',
            '',
            'sᴛᴇᴘ 1/6 • ᴄʜᴏᴏsᴇ ᴍᴇᴅɪᴀ',
            'ᴄᴏʟʟᴀɢᴇ ᴀɴᴅ sʟɪᴅᴇsʜᴏᴡ ᴄᴏsᴛ 20 ᴛᴏᴋᴇɴs.'
        ].join('\n'),
        reply_markup: { inline_keyboard: rows }
    });
}


async function chooseBlock(ctx) {
    await ctx.reply({
        text: [
            '˹ ᴘᴏsᴛ ᴀssɪsᴛᴀɴᴛ ˼',
            '',
            'sᴛᴇᴘ 4/6 • ᴄʜᴏᴏsᴇ ʀɪᴄʜ ᴛᴇxᴛ ʙʟᴏᴄᴋ'
        ].join('\n'),
        reply_markup: {
            inline_keyboard: [
                [
                    { text: '˹ ᴘᴀʀᴀɢʀᴀᴘʜ ˼', callback_data: 'post_block:paragraph', style: 'success' },
                    { text: '˹ ʙʟᴏᴄᴋᴏᴜᴏᴛᴇ ˼', callback_data: 'post_block:blockquote', style: 'primary' }
                ],
                [
                    { text: '˹ ᴘᴜʟʟ ᴏᴜᴏᴛᴇ ˼', callback_data: 'post_block:pull_quote', style: 'primary' },
                    { text: '˹ ᴅᴇᴛᴀɪʟs ˼', callback_data: 'post_block:details', style: 'primary' }
                ],
                [
                    { text: '˹ ʜᴇᴀᴅɪɴɢ ˼', callback_data: 'post_block:heading', style: 'success' },
                    { text: '˹ ʟɪsᴛ ˼', callback_data: 'post_block:list', style: 'success' },
                    { text: '˹ ᴛᴀʙʟᴇ ˼', callback_data: 'post_block:table', style: 'primary' }
                ],
                [
                    { text: '˹ ᴄᴏɴᴛɪɴᴜᴇ ᴛᴏ ʙᴜᴛᴛᴏɴs ˼', callback_data: 'post_blocks_continue', style: 'success' }
                ]
            ]
        }
    });
}


async function askButtons(ctx) {
    await ctx.reply({
        text: [
            '˹ ᴘᴏsᴛ ᴀssɪsᴛᴀɴᴛ ˼',
            '',
            'sᴛᴇᴘ 5/6 • ᴀᴅᴅ ʙᴜᴛᴛᴏɴs'
        ].join('\n'),
        reply_markup: {
            inline_keyboard: [
                [
                    { text: '˹ ʀɪᴄʜ ʙᴜᴛᴛᴏɴs ˼', callback_data: 'post_buttons:rich', style: 'success' },
                    { text: '˹ ɪɴʟɪɴᴇ ʙᴜᴛᴛᴏɴs ˼', callback_data: 'post_buttons:inline', style: 'primary' }
                ],
                [
                    { text: '˹ ɴᴏ ʙᴜᴛᴛᴏɴs ˼', callback_data: 'post_buttons:none', style: 'primary' }
                ]
            ]
        }
    });
}


async function handleCallback(ctx) {
    const query = ctx.callbackQuery;
    const data = query?.data;
    const telegramUser = ctx.from || query?.from;
    if (!data || !telegramUser?.id) return;

    const session = getSession(telegramUser.id);
    if (data.startsWith('dashboard_channel:')) {
        const channelId = data.split(':')[1];
        const channels = await getConnectedChannels(telegramUser.id);
        const channel = channels.find((item) => String(item.telegramChatId) === channelId);
        if (!channel) {
            await ctx.answerCallbackQuery({ text: 'Channel not found.', show_alert: true });
            return;
        }

        const richChannel = new RichMessageBuilder()
            .heading('˹ ᴄʜᴀɴɴᴇʟ ˼', 2)
            .divider();

        richChannel
            .table([
                [richTableCell('ɴᴀᴍᴇ'), richTableCell(channel.name)],
                [richTableCell('ᴜsᴇʀɴᴀᴍᴇ'), richTableCell(channel.username ? '@' + channel.username : 'ɴᴏ ᴜsᴇʀɴᴀᴍᴇ')],
                [richTableCell('ɪᴅ'), richTableCell(String(channel.telegramChatId))],
                [richTableCell('ᴄᴀɴ ᴘᴏsᴛ'), richTableCell(channel.canPost ? 'ʏᴇs' : 'ɴᴏ')]
            ], { is_bordered: true, is_striped: true })
            .buttons([
                richMessageButton('˹ ᴍᴀᴋᴇ ᴘᴏsᴛ ˼', {
                    callback_data: `dashboard_make_post:${channelId}`,
                    style: 'success'
                })
            ], 'center');

        await ctx.api.sendRichMessage({
            chat_id: callbackChatId(ctx),
            rich_message: richChannel.build()
        });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data.startsWith('dashboard_make_post:')) {
        const channelId = data.split(':')[1];
        createSession(telegramUser.id, { channelId, step: 'media_type' });
        const user = await getOrCreateUser(telegramUser);
        await askMediaType(ctx, user.statusPlan);
        await ctx.answerCallbackQuery({ text: 'Channel selected.' });
        return;
    }

    if (data.startsWith('post_channel:')) {
        updateSession(telegramUser.id, { channelId: data.split(':')[1], step: 'media_type' });
        const user = await getOrCreateUser(telegramUser);
        await askMediaType(ctx, user.statusPlan);
        await ctx.answerCallbackQuery({ text: 'Channel selected.' });
        return;
    }

    if (data.startsWith('post_media:') && session) {
        const mediaType = data.split(':')[1];
        updateSession(telegramUser.id, { mediaType, step: 'media', media: [] });
        const multi = ['collage', 'slideshow'].includes(mediaType);
        await ctx.reply({
            text: multi
                ? `Send 2 media items for ${mediaType}.`
                : `Send a ${mediaType === 'gif' ? 'GIF' : mediaType}.`
        });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data.startsWith('post_block:') && session) {
        const blockType = data.split(':')[1];
        updateSession(telegramUser.id, { blockType, step: 'text' });
        if (blockType === 'table') {
            await ctx.reply({
                text: 'ᴡʀᴀᴘ ᴛʜɪs ᴛᴀʙʟᴇ ɪɴ ᴀ ʙʟᴏᴄᴋᴏᴜᴏᴛᴇ?',
                reply_markup: {
                    inline_keyboard: [[
                        { text: '˹ ʏᴇs ˼', callback_data: 'post_table_quote:yes', style: 'success' },
                        { text: '˹ ɴᴏ ˼', callback_data: 'post_table_quote:no', style: 'primary' }
                    ]]
                }
            });
            await ctx.answerCallbackQuery();
            return;
        }
        if (blockType === 'paragraph') {
            await ctx.reply({
                text: 'ᴄʜᴏᴏsᴇ ᴛᴇxᴛ sᴛʏʟᴇ:',
                reply_markup: {
                    inline_keyboard: [
                        [
                            { text: '˹ ʙᴏʟᴅ ˼', callback_data: 'post_paragraph_style:bold', style: 'success' },
                            { text: '˹ ɪᴛᴀʟɪᴄ ˼', callback_data: 'post_paragraph_style:italic', style: 'primary' }
                        ],
                        [
                            { text: '˹ U͟͟n͟͟d͟͟e͟͟r͟͟l͟͟i͟͟n͟͟e͟͟ ˼', callback_data: 'post_paragraph_style:underline', style: 'primary' },
                            { text: '˹ sᴛʀɪᴋᴇᴛʜʀᴏᴜɢʜ ˼', callback_data: 'post_paragraph_style:strikethrough', style: 'primary' }
                        ],
                        [
                            { text: '˹ sᴘᴏɪʟᴇʀ ˼', callback_data: 'post_paragraph_style:spoiler', style: 'primary' },
                            { text: '˹ ᴄᴏᴅᴇ ˼', callback_data: 'post_paragraph_style:code', style: 'primary' }
                        ],
                        [
                            { text: '˹ ɴᴏʀᴍᴀʟ ˼', callback_data: 'post_paragraph_style:normal', style: 'primary' }
                        ]
                    ]
                }
            });
            await ctx.answerCallbackQuery();
            return;
        }
        await ctx.reply({
            text: 'Send the text for this block. You can add another block afterward.'
        });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data.startsWith('post_paragraph_style:') && session) {
        updateSession(telegramUser.id, {
            paragraphStyle: data.split(':')[1],
            step: 'text'
        });
        await ctx.reply({ text: 'Send the paragraph text.' });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data.startsWith('post_table_quote:') && session) {
        updateSession(telegramUser.id, { tableBlockQuote: data === 'post_table_quote:yes', step: 'table_bordered' });
        await ctx.reply({
            text: 'ᴀᴅᴅ ᴛᴀʙʟᴇ ʙᴏʀᴅᴇʀ?',
            reply_markup: {
                inline_keyboard: [[
                    { text: '˹ ᴛʀᴜᴇ ˼', callback_data: 'post_table_bordered:true', style: 'success' },
                    { text: '˹ ғᴀʟsᴇ ˼', callback_data: 'post_table_bordered:false', style: 'primary' }
                ]]
            }
        });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data.startsWith('post_table_bordered:') && session) {
        updateSession(telegramUser.id, { tableBordered: data === 'post_table_bordered:true', step: 'table_striped' });
        await ctx.reply({
            text: 'sᴛʀɪᴘᴇᴅ ᴛᴀʙʟᴇ?',
            reply_markup: {
                inline_keyboard: [[
                    { text: '˹ ᴛʀᴜᴇ ˼', callback_data: 'post_table_striped:true', style: 'success' },
                    { text: '˹ ғᴀʟsᴇ ˼', callback_data: 'post_table_striped:false', style: 'primary' }
                ]]
            }
        });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data.startsWith('post_table_striped:') && session) {
        updateSession(telegramUser.id, { tableStriped: data === 'post_table_striped:true', step: 'table_compact' });
        await ctx.reply({
            text: 'ᴄᴏᴍᴘᴀᴄᴛ ᴛᴀʙʟᴇ?',
            reply_markup: {
                inline_keyboard: [[
                    { text: '˹ ᴛʀᴜᴇ ˼', callback_data: 'post_table_compact:true', style: 'success' },
                    { text: '˹ ғᴀʟsᴇ ˼', callback_data: 'post_table_compact:false', style: 'primary' }
                ]]
            }
        });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data.startsWith('post_table_compact:') && session) {
        updateSession(telegramUser.id, { tableCompact: data === 'post_table_compact:true', step: 'table_text' });
        await ctx.reply({
            text: 'Send table rows, one row per line, using | for columns:\n\nTEXT | TEXT | TEXT\nTEXT | TEXT | TEXT'
        });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data === 'post_blocks_continue' && session) {
        await askButtons(ctx);
        await ctx.answerCallbackQuery();
        return;
    }

    if (data === 'post_add_block' && session) {
        await chooseBlock(ctx);
        await ctx.answerCallbackQuery();
        return;
    }

    if (data === 'post_button_add' && session) {
        updateSession(telegramUser.id, { step: 'button_text', pendingButton: null });
        await ctx.reply({ text: 'Send the next button text.' });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data === 'post_button_done' && session) {
        updateSession(telegramUser.id, { step: 'preview' });
        await ctx.reply({
            text: '˹ sᴛᴇᴘ 6/6 • ʀᴇᴀᴅʏ ᴛᴏ ᴘʀᴇᴠɪᴇᴡ ˼',
            reply_markup: {
                inline_keyboard: [[
                    { text: '˹ ᴘʀᴇᴠɪᴇᴡ ˼', callback_data: 'post_preview', style: 'success' },
                    { text: '˹ ᴄᴀɴᴄᴇʟ ˼', callback_data: 'post_cancel', style: 'primary' }
                ]]
            }
        });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data.startsWith('post_buttons:') && session) {
        const mode = data.split(':')[1];
        updateSession(telegramUser.id, { buttonMode: mode });
        if (mode === 'none') {
            updateSession(telegramUser.id, { step: 'preview' });
            await ctx.reply({
                text: '˹ sᴛᴇᴘ 6/6 • ʀᴇᴀᴅʏ ᴛᴏ ᴘʀᴇᴠɪᴇᴡ ˼',
                reply_markup: {
                    inline_keyboard: [[
                        { text: '˹ ᴘʀᴇᴠɪᴇᴡ ˼', callback_data: 'post_preview', style: 'success' },
                        { text: '˹ ᴄᴀɴᴄᴇʟ ˼', callback_data: 'post_cancel', style: 'primary' }
                    ]]
                }
            });
        } else {
            updateSession(telegramUser.id, { step: 'button_text' });
            await ctx.reply({ text: 'Send the button text.' });
        }
        await ctx.answerCallbackQuery();
        return;
    }

    if (data.startsWith('post_quote:') && session) {
        updateSession(telegramUser.id, { blockQuote: data === 'post_quote:yes', step: 'choose_block' });
        await chooseBlock(ctx);
        await ctx.answerCallbackQuery();
        return;
    }

    if (data === 'post_button_add' && session) {
        updateSession(telegramUser.id, { step: 'button_text', pendingButton: null });
        await ctx.reply({ text: 'Send the next button text.' });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data === 'post_button_done' && session) {
        updateSession(telegramUser.id, { step: 'preview' });
        await ctx.reply({
            text: '˹ sᴛᴇᴘ 6/6 • ʀᴇᴀᴅʏ ᴛᴏ ᴘʀᴇᴠɪᴇᴡ ˼',
            reply_markup: {
                inline_keyboard: [[
                    { text: '˹ ᴘʀᴇᴠɪᴇᴡ ˼', callback_data: 'post_preview', style: 'success' },
                    { text: '˹ ᴄᴀɴᴄᴇʟ ˼', callback_data: 'post_cancel', style: 'primary' }
                ]]
            }
        });
        await ctx.answerCallbackQuery();
        return;
    }

    if (data === 'post_preview' && session) {
        await previewPost(ctx, session);
        await ctx.answerCallbackQuery();
        return;
    }

    if (data === 'post_send' && session) {
        const sent = await sendPost(ctx, session);
        await ctx.answerCallbackQuery({ text: sent ? 'Post sent.' : 'Post was not sent.' });
        if (sent) clearSession(telegramUser.id);
        return;
    }

    if (data === 'post_cancel') {
        clearSession(telegramUser.id);
        await ctx.reply({ text: 'Post cancelled.' });
        await ctx.answerCallbackQuery();
    }
}


async function handleMessage(ctx) {
    const telegramUser = ctx.from || ctx.message?.from;
    if (!telegramUser?.id) return false;

    const session = getSession(telegramUser.id);
    if (!session) return false;

    const message = ctx.message;
    if (session.step === 'media') {
        const media = mediaFromMessage(message);
        if (!media) {
            await ctx.reply({ text: 'Please send photo, video or GIF media.' });
            return true;
        }

        session.media.push(media);
        const multi = ['collage', 'slideshow'].includes(session.mediaType);
        if (multi && session.media.length < 2) {
            await ctx.reply({ text: `Send another media item (${session.media.length}/2).` });
            return true;
        }

        updateSession(telegramUser.id, { step: 'blockquote', media: session.media });
        const keyboard = new InlineKeyboardBuilder()
            .text('Yes', 'post_quote:yes')
            .text('No', 'post_quote:no');
        await ctx.reply({ text: 'Wrap media in blockquote?', reply_markup: keyboard.build() });
        return true;
    }

    if (session.step === 'schedule_time') {
        const scheduledAt = message.text || '';
        const parsed = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/.exec(scheduledAt);
        if (!parsed) {
            await ctx.reply({ text: 'Invalid format. Send YYYY-MM-DD HH:mm.' });
            return true;
        }
        const date = new Date(scheduledAt.replace(' ', 'T') + ':00');
        if (Number.isNaN(date.getTime()) || date.getTime() <= Date.now()) {
            await ctx.reply({ text: 'Scheduled time must be a valid future date and time.' });
            return true;
        }

        updateSession(telegramUser.id, { scheduledAt: date.toISOString(), step: session.channelId ? 'media_type' : 'channel' });
        if (session.channelId) {
            const user = await getOrCreateUser(telegramUser);
            await askMediaType(ctx, user.statusPlan);
        } else {
            await selectChannel(ctx);
        }
        return true;
    }

    if (session.step === 'blockquote') return true;

    if (session.step === 'text') {
        const block = {
            type: session.blockType,
            text: message.text || '',
            style: session.blockType === 'paragraph' ? session.paragraphStyle : 'normal'
        };
        session.blocks.push(block);
        updateSession(telegramUser.id, { text: message.text || '', blocks: session.blocks, step: 'blocks' });

        await ctx.reply({
            text: '˹ ʙʟᴏᴄᴋ sᴀᴠᴇᴅ ˼',
            reply_markup: {
                inline_keyboard: [
                    [
                        { text: '˹ ᴀᴅᴅ ᴀɴᴏᴛʜᴇʀ ʙʟᴏᴄᴋ ˼', callback_data: 'post_add_block', style: 'primary' },
                        { text: '˹ ᴄᴏɴᴛɪɴᴜᴇ ˼', callback_data: 'post_blocks_continue', style: 'success' }
                    ]
                ]
            }
        });
        return true;
    }

    if (session.step === 'table_text') {
        const block = {
            type: 'table',
            text: message.text || '',
            blockQuote: Boolean(session.tableBlockQuote),
            bordered: Boolean(session.tableBordered),
            striped: Boolean(session.tableStriped),
            compact: Boolean(session.tableCompact)
        };
        session.blocks.push(block);
        updateSession(telegramUser.id, { text: message.text || '', blocks: session.blocks, step: 'blocks' });
        await ctx.reply({
            text: '˹ ᴛᴀʙʟᴇ sᴀᴠᴇᴅ ˼',
            reply_markup: {
                inline_keyboard: [[
                    { text: '˹ ᴀᴅᴅ ᴀɴᴏᴛʜᴇʀ ʙʟᴏᴄᴋ ˼', callback_data: 'post_add_block', style: 'primary' },
                    { text: '˹ ᴄᴏɴᴛɪɴᴜᴇ ˼', callback_data: 'post_blocks_continue', style: 'success' }
                ]]
            }
        });
        return true;
    }

    if (session.step === 'blocks') return true;

    if (session.step === 'button_text') {
        session.pendingButton = { text: message.text || '' };
        updateSession(telegramUser.id, { step: 'button_url', pendingButton: session.pendingButton });
        await ctx.reply({ text: 'Send the button URL.' });
        return true;
    }

    if (session.step === 'button_url') {
        session.pendingButton.url = message.text || '';
        updateSession(telegramUser.id, { step: 'button_style', pendingButton: session.pendingButton });
        await ctx.reply({ text: 'Send style: primary, success or danger.' });
        return true;
    }

    if (session.step === 'button_style') {
        session.pendingButton.style = message.text || 'primary';
        const button = { ...session.pendingButton };
        if (session.buttonMode === 'rich') session.richButtons.push(button);
        else session.inlineButtons.push(button);
        updateSession(telegramUser.id, { step: 'button_done', pendingButton: null, richButtons: session.richButtons, inlineButtons: session.inlineButtons });
        const keyboard = new InlineKeyboardBuilder()
            .text('Add another', 'post_button_add')
            .text('Done', 'post_button_done');
        await ctx.reply({ text: 'Button saved.', reply_markup: keyboard.build() });
        return true;
    }

    return false;
}


async function previewPost(ctx, session) {
    const api = ctx.api;
    const chatId = callbackChatId(ctx);
    const richMessage = buildRichPost(session);
    const params = { chat_id: chatId, rich_message: richMessage };

    if (session.inlineButtons.length) {
        params.reply_markup = {
            inline_keyboard: [session.inlineButtons.map((button) => ({
                text: button.text,
                url: button.url,
                style: button.style
            }))]
        };
    }

    await api.sendRichMessage(params);
    await ctx.reply({
        text: '˹ ᴘʀᴇᴠɪᴇᴡ ˼',
        reply_markup: {
            inline_keyboard: [[
                { text: '˹ sᴇɴᴅ ᴘᴏsᴛ ˼', callback_data: 'post_send', style: 'success' },
                { text: '˹ ᴇᴅɪᴛ / ᴄᴀɴᴄᴇʟ ˼', callback_data: 'post_cancel', style: 'primary' }
            ]]
        }
    });
}


async function sendPost(ctx, session) {
    const ownedChannel = await ConnectedChannel.findOne({
        where: {
            telegramChatId: String(session.channelId),
            ownerTelegramId: String(session.userId),
            canPost: true
        }
    });
    if (!ownedChannel) {
        await ctx.reply({ text: 'You no longer have posting access to this channel.' });
        return false;
    }

    const mediaCost = ['collage', 'slideshow'].includes(session.mediaType)
        ? costs[session.mediaType]
        : 0;
    const scheduledCost = session.scheduled ? costs.scheduledPost : 0;
    const totalCost = mediaCost + scheduledCost;

    if (totalCost > 0) {
        const debit = await spendTokens(session.userId, totalCost);
        if (!debit.ok) {
            await ctx.reply({
                text: debit.reason === 'insufficient_tokens'
                    ? `Insufficient tokens. This post requires ${totalCost} tokens; balance: ${debit.balance}.`
                    : 'Could not debit tokens.'
            });
            return;
        }
    }

    const richMessage = buildRichPost(session);
    const params = {
        chat_id: Number(session.channelId),
        rich_message: richMessage
    };
    if (session.inlineButtons.length) {
        params.reply_markup = {
            inline_keyboard: [session.inlineButtons.map((button) => ({
                text: button.text,
                url: button.url,
                style: button.style
            }))]
        };
    }
    if (session.scheduled) {
        await ScheduledPost.create({
            ownerTelegramId: session.userId,
            channelTelegramId: session.channelId,
            richMessage: JSON.stringify(richMessage),
            replyMarkup: session.inlineButtons.length ? JSON.stringify(params.reply_markup) : null,
            scheduledAt: new Date(session.scheduledAt)
        });
        await ctx.reply({ text: `Post scheduled for ${session.scheduledAt}.` });
        return;
    }

    await ctx.api.sendRichMessage(params);
    await ctx.reply({ text: 'Post sent to the selected channel.' });
}


function buildRichPost(session) {
    const builder = new RichMessageBuilder();
    const media = session.media || [];

    if (media.length === 1) {
        const item = media[0];
        if (item.kind === 'photo') builder.photo({ type: 'photo', media: item.media });
        if (item.kind === 'video') builder.video({ type: 'video', media: item.media });
        if (item.kind === 'gif') builder.animation({ type: 'animation', media: item.media });
    } else if (media.length > 1 && session.mediaType === 'slideshow') {
        builder.slideshow((slideshow) => {
            for (const item of media) {
                if (item.kind === 'photo') slideshow.photo({ type: 'photo', media: item.media });
                if (item.kind === 'video') slideshow.video({ type: 'video', media: item.media });
                if (item.kind === 'gif') slideshow.animation({ type: 'animation', media: item.media });
            }
        });
    } else if (media.length > 1 && session.mediaType === 'collage') {
        builder.collage((collage) => {
            for (const item of media) {
                if (item.kind === 'photo') collage.photo({ type: 'photo', media: item.media });
                if (item.kind === 'video') collage.video({ type: 'video', media: item.media });
                if (item.kind === 'gif') collage.animation({ type: 'animation', media: item.media });
            }
        });
    }

    const blocks = session.blocks?.length ? session.blocks : [{ type: session.blockType || 'paragraph', text: session.text || '' }];
    for (const block of blocks) {
        if (block.type === 'heading') builder.heading(block.text, 3);
        else if (block.type === 'blockquote' || session.blockQuote) builder.blockquote((quote) => quote.paragraph(block.text));
        else if (block.type === 'pull_quote') builder.pullQuote(block.text);
        else if (block.type === 'details') builder.details('Details', (details) => details.paragraph(block.text));
        else if (block.type === 'list') builder.list([{ blocks: [{ type: 'paragraph', text: block.text }] }]);
        else if (block.type === 'table') {
            const rows = String(block.text)
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(Boolean)
                .map((line) => line.split('|').map((cell) => richTableCell(cell.trim())));
            if (rows.length) {
                const tableOptions = {};
                if (block.bordered) tableOptions.is_bordered = true;
                if (block.striped) tableOptions.is_striped = true;
                if (block.compact) tableOptions.is_compact = true;
                const table = new RichMessageBuilder().table(rows, tableOptions);
                if (block.blockQuote) builder.blockquote(table);
                else builder.table(rows, tableOptions);
            }
        }
        else {
            if (block.type === 'paragraph' && block.style && block.style !== 'normal') {
                const richText = new RichTextBuilder();
                if (block.style === 'bold') richText.bold(block.text);
                if (block.style === 'italic') richText.italic(block.text);
                if (block.style === 'underline') richText.underline(block.text);
                if (block.style === 'strikethrough') richText.strikethrough(block.text);
                if (block.style === 'spoiler') richText.spoiler(block.text);
                if (block.style === 'code') richText.code(block.text);
                builder.paragraph(richText.build());
            } else {
                builder.paragraph(block.text);
            }
        }
    }

    if (session.richButtons.length) {
        builder.buttons(session.richButtons.map((button) =>
            richMessageButton(button.text, {
                url: button.url,
                style: button.style
            })
        ), 'center');
    }

    return builder.build();
}


async function scheduledPost(ctx) {
    const telegramUser = ctx.from || ctx.message?.from;
    const user = await getOrCreateUser(telegramUser);
    if (user.statusPlan === 'FREE' && !isOwnerId(telegramUser.id)) {
        await ctx.reply({ text: 'Scheduled posts require PRO or BUSINESS.' });
        return;
    }
    createSession(user.telegramId, { scheduled: true, step: 'schedule_time' });
    await ctx.reply({ text: `Scheduling costs ${costs.scheduledPost} tokens. Send the date and time (YYYY-MM-DD HH:mm).` });
}


async function cancelPost(ctx) {
    clearSession((ctx.from || ctx.message?.from)?.id);
    await ctx.reply({ text: 'Post assistant cancelled.' });
}


module.exports = {
    makePost,
    scheduledPost,
    cancelPost,
    handleCallback,
    handleMessage,
    chooseBlock,
    askMediaType,
    postKeyboard
};

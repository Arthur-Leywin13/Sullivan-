const { Op } = require('sequelize');
const { ScheduledPost, ConnectedChannel, User } = require('../src/models');


async function notifyPostOwner(api, post, outcome) {
    try {
        const user = await User.findByPk(String(post.ownerTelegramId));
        if (!user || user.notificationsEnabled === false) return;
        if (outcome === 'sent' && user.notifyOnPostSent === false) return;
        if (outcome === 'failed' && user.notifyOnPostFailed === false) return;
        const message = outcome === 'sent'
            ? `Sullivan: your scheduled post #${post.id} was published successfully.`
            : `Sullivan: your scheduled post #${post.id} could not be published. Check the channel permissions and post history.`;
        await api.sendMessage({ chat_id: Number(post.ownerTelegramId), text: message });
    } catch (error) {
        console.error('Could not notify scheduled post owner:', error);
    }
}

async function claimScheduledPost(postId, model = ScheduledPost) {
    // A conditional UPDATE is an atomic claim across workers sharing the same DB.
    // Only the worker that changes scheduled -> processing may send this post.
    const [claimed] = await model.update(
        { status: 'processing' },
        { where: { id: postId, status: 'scheduled' } }
    );
    return claimed === 1;
}

function startScheduledPostRunner(api) {
    let isRunning = false;

    const runDuePosts = async () => {
        // Avoid overlapping polling cycles in this process; the database claim
        // below also protects against other processes/workers.
        if (isRunning) return;
        isRunning = true;

        try {
            // A worker may crash after claiming a post. Move old leases to
            // failed for manual review; never auto-retry an uncertain Telegram send.
            await ScheduledPost.update(
                { status: 'failed' },
                {
                    where: {
                        status: 'processing',
                        updatedAt: { [Op.lt]: new Date(Date.now() - 15 * 60 * 1000) }
                    }
                }
            );

            const posts = await ScheduledPost.findAll({
                where: {
                    status: 'scheduled',
                    scheduledAt: { [Op.lte]: new Date() }
                },
                order: [['scheduledAt', 'ASC']],
                limit: 50
            });

            for (const post of posts) {
                let claimed = false;
                try {
                    claimed = await claimScheduledPost(post.id);
                    if (!claimed) continue;

                    const channel = await ConnectedChannel.findOne({
                        where: {
                            telegramChatId: String(post.channelTelegramId),
                            ownerTelegramId: String(post.ownerTelegramId),
                            canPost: true
                        }
                    });
                    if (!channel) {
                        await post.update({ status: 'failed' });
                        await notifyPostOwner(api, post, 'failed');
                        console.error(`Scheduled post ${post.id} stopped: channel ownership or posting permission is missing.`);
                        continue;
                    }

                    const params = {
                        chat_id: Number(post.channelTelegramId),
                        rich_message: JSON.parse(post.richMessage)
                    };
                    if (post.replyMarkup) {
                        params.reply_markup = JSON.parse(post.replyMarkup);
                    }

                    await api.sendRichMessage(params);
                    await post.update({ status: 'sent' });
                    await notifyPostOwner(api, post, 'sent');
                } catch (error) {
                    if (claimed) {
                        try {
                            // Do not automatically retry an uncertain Telegram send:
                            // it may have reached Telegram before a network error.
                            await post.update({ status: 'failed' });
                            await notifyPostOwner(api, post, 'failed');
                        } catch (updateError) {
                            console.error('Could not mark scheduled post as failed:', updateError);
                        }
                    }
                    console.error('Scheduled post failed:', error);
                }
            }
        } catch (error) {
            console.error('Scheduled post polling failed:', error);
        } finally {
            isRunning = false;
        }
    };

    runDuePosts();
    return setInterval(runDuePosts, 30 * 1000);
}

module.exports = { startScheduledPostRunner, claimScheduledPost };

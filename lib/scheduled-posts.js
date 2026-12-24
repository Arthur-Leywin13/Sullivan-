const { Op } = require('sequelize');
const { ScheduledPost, ConnectedChannel } = require('../src/models');

function startScheduledPostRunner(api) {
    let isRunning = false;

    const runDuePosts = async () => {
        // Prevent overlapping polling cycles inside this process.
        // This is not a distributed lock; run only one worker until DB-level
        // claiming is introduced for multi-instance deployments.
        if (isRunning) return;
        isRunning = true;

        try {
            const posts = await ScheduledPost.findAll({
                where: {
                    status: 'scheduled',
                    scheduledAt: { [Op.lte]: new Date() }
                }
            });

            for (const post of posts) {
                try {
                    const channel = await ConnectedChannel.findOne({
                        where: {
                            telegramChatId: String(post.channelTelegramId),
                            ownerTelegramId: String(post.ownerTelegramId),
                            canPost: true
                        }
                    });
                    if (!channel) {
                        await post.update({ status: 'failed' });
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
                } catch (error) {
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

module.exports = { startScheduledPostRunner };

const { Op } = require('sequelize');
const { ScheduledPost } = require('../src/models');


function startScheduledPostRunner(api) {
    const runDuePosts = async () => {
        const posts = await ScheduledPost.findAll({
            where: {
                status: 'scheduled',
                scheduledAt: { [Op.lte]: new Date() }
            }
        });

        for (const post of posts) {
            try {
                const params = {
                    chat_id: Number(post.channelTelegramId),
                    rich_message: JSON.parse(post.richMessage)
                };
                if (post.replyMarkup) params.reply_markup = JSON.parse(post.replyMarkup);
                await api.sendRichMessage(params);
                await post.update({ status: 'sent' });
            } catch (error) {
                console.error('Scheduled post failed:', error);
            }
        }
    };

    runDuePosts().catch(console.error);
    return setInterval(runDuePosts, 30 * 1000);
}


module.exports = { startScheduledPostRunner };

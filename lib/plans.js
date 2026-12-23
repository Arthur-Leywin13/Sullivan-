const { plans } = require('../config/pricing');
const { User } = require('../src/models');


function getPlan(planName) {
    return plans[planName] || null;
}


async function getUserPlan(telegramId) {
    const user = await User.findByPk(String(telegramId));
    return user ? user.statusPlan : null;
}


async function setUserPlan(telegramId, planName) {
    if (!plans[planName]) {
        throw new Error(`Unknown plan: ${planName}`);
    }

    const user = await User.findByPk(String(telegramId));
    if (!user) return null;

    await user.update({ statusPlan: planName });
    return user;
}


module.exports = {
    getPlan,
    getUserPlan,
    setUserPlan
};

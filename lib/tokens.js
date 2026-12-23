const { User } = require('../src/models');
const { isOwnerId } = require('./owner');


async function spendTokens(telegramId, amount) {
    if (isOwnerId(telegramId)) {
        return { ok: true, balance: Infinity, owner: true };
    }

    const user = await User.findByPk(String(telegramId));
    if (!user) return { ok: false, reason: 'user_not_found' };
    if (user.jetons < amount) return { ok: false, reason: 'insufficient_tokens', balance: user.jetons };

    await user.update({ jetons: user.jetons - amount });
    return { ok: true, balance: user.jetons };
}


async function addTokens(telegramId, amount) {
    const user = await User.findByPk(String(telegramId));
    if (!user) return null;

    await user.update({ jetons: user.jetons + amount });
    return user.jetons;
}


module.exports = {
    spendTokens,
    addTokens
};

const { Op, literal } = require('sequelize');
const { User } = require('../src/models');
const { isOwnerId } = require('./owner');

function validateTokenAmount(amount) {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
        throw new TypeError('Token amount must be a positive safe integer');
    }
}

async function spendTokens(telegramId, amount) {
    validateTokenAmount(amount);

    if (isOwnerId(telegramId)) {
        return { ok: true, balance: Infinity, owner: true };
    }

    const [updatedRows] = await User.update(
        { jetons: literal(`jetons - ${amount}`) },
        {
            where: {
                telegramId: String(telegramId),
                jetons: { [Op.gte]: amount }
            }
        }
    );

    if (updatedRows === 0) {
        const user = await User.findByPk(String(telegramId));
        if (!user) return { ok: false, reason: 'user_not_found' };
        return { ok: false, reason: 'insufficient_tokens', balance: user.jetons };
    }

    const user = await User.findByPk(String(telegramId));
    return { ok: true, balance: user.jetons };
}

async function addTokens(telegramId, amount) {
    validateTokenAmount(amount);

    const user = await User.findByPk(String(telegramId));
    if (!user) return null;

    await user.increment('jetons', { by: amount });
    await user.reload();
    return user.jetons;
}

module.exports = {
    spendTokens,
    addTokens
};

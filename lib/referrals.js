const sequelize = require('../src/database');
const { User, Referral } = require('../src/models');


const REFERRER_REWARD = 30;
const REFERRED_REWARD = 15;


async function applyReferral(referredTelegramId, referralCode) {
    if (!referralCode) return null;

    const referredId = String(referredTelegramId);
    const referred = await User.findByPk(referredId);
    if (!referred) return null;

    const existing = await Referral.findOne({ where: { referredId } });
    if (existing) return existing;

    const referrer = await User.findOne({ where: { telegramId: String(referralCode) } });
    if (!referrer) return null;

    if (String(referrer.telegramId) === referredId) return null;

    return sequelize.transaction(async (transaction) => {
        const alreadyReferred = await Referral.findOne({
            where: { referredId },
            transaction
        });
        if (alreadyReferred) return alreadyReferred;

        await referrer.update(
            { jetons: referrer.jetons + REFERRER_REWARD },
            { transaction }
        );
        await referred.update(
            { jetons: referred.jetons + REFERRED_REWARD, referredById: String(referrer.telegramId) },
            { transaction }
        );

        return Referral.create({
            referrerId: String(referrer.telegramId),
            referredId,
            referrerReward: REFERRER_REWARD,
            referredReward: REFERRED_REWARD,
            status: 'rewarded'
        }, { transaction });
    });
}


async function getReferralStats(telegramId) {
    const referrals = await Referral.count({
        where: { referrerId: String(telegramId), status: 'rewarded' }
    });

    return {
        count: referrals,
        rewardPerReferral: REFERRER_REWARD,
        totalEarned: referrals * REFERRER_REWARD
    };
}


module.exports = {
    applyReferral,
    getReferralStats,
    REFERRER_REWARD,
    REFERRED_REWARD
};

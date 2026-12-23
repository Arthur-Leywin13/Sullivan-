const { DataTypes } = require('sequelize');
const sequelize = require('../database');


const Referral = sequelize.define('Referral', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    referrerId: {
        type: DataTypes.BIGINT,
        allowNull: false
    },
    referredId: {
        type: DataTypes.BIGINT,
        allowNull: false,
        unique: true
    },
    referrerReward: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 30
    },
    referredReward: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 15
    },
    status: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'rewarded',
        validate: {
            isIn: [['pending', 'rewarded']]
        }
    }
}, {
    tableName: 'referrals',
    timestamps: true
});


module.exports = Referral;

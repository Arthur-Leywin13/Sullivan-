const { DataTypes } = require('sequelize');
const sequelize = require('../database');


const User = sequelize.define('User', {
    telegramId: {
        type: DataTypes.BIGINT,
        allowNull: false,
        primaryKey: true
    },
    firstName: {
        type: DataTypes.STRING,
        allowNull: true
    },
    username: {
        type: DataTypes.STRING,
        allowNull: true
    },
    language: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'en'
    },
    timezone: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'UTC'
    },
    notificationsEnabled: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true
    },
    notifyOnPostSent: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true
    },
    notifyOnPostFailed: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true
    },
    preferredChannelTelegramId: {
        type: DataTypes.STRING,
        allowNull: true
    },
    statusPlan: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'FREE',
        validate: {
            isIn: [['FREE', 'PRO', 'BUSINESS']]
        }
    },
    jetons: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 60
    },
    referralCode: {
        type: DataTypes.STRING,
        allowNull: true
    },
    referredById: {
        type: DataTypes.BIGINT,
        allowNull: true
    },
    planExpiresAt: {
        type: DataTypes.DATE,
        allowNull: true
    },
    planExpiryReminderSentAt: {
        type: DataTypes.DATE,
        allowNull: true
    }
}, {
    tableName: 'users',
    timestamps: true,
    indexes: [
        {
            unique: true,
            fields: ['referralCode']
        }
    ]
});


module.exports = User;
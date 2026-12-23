const { DataTypes } = require('sequelize');
const sequelize = require('../database');


const ScheduledPost = sequelize.define('ScheduledPost', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    ownerTelegramId: {
        type: DataTypes.BIGINT,
        allowNull: false
    },
    channelTelegramId: {
        type: DataTypes.BIGINT,
        allowNull: false
    },
    richMessage: {
        type: DataTypes.TEXT,
        allowNull: false
    },
    replyMarkup: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    scheduledAt: {
        type: DataTypes.DATE,
        allowNull: false
    },
    status: {
        type: DataTypes.STRING,
        allowNull: false,
        defaultValue: 'scheduled'
    }
}, {
    tableName: 'scheduled_posts',
    timestamps: true
});


module.exports = ScheduledPost;

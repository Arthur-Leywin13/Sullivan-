const { DataTypes } = require('sequelize');
const sequelize = require('../database');


const ConnectedChannel = sequelize.define('ConnectedChannel', {
    telegramChatId: {
        type: DataTypes.BIGINT,
        allowNull: false,
        primaryKey: true
    },
    ownerTelegramId: {
        type: DataTypes.BIGINT,
        allowNull: false
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    username: {
        type: DataTypes.STRING,
        allowNull: true
    },
    canPost: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false
    }
}, {
    tableName: 'connected_channels',
    timestamps: true
});


module.exports = ConnectedChannel;

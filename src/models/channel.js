const { DataTypes } = require('sequelize');
const sequelize = require('../database');


const Channel = sequelize.define('Channel', {
    id: {
        type: DataTypes.INTEGER,
        autoIncrement: true,
        primaryKey: true
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    href: {
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        validate: {
            isUrl: true
        }
    },
    telegramChatId: {
        type: DataTypes.STRING,
        allowNull: true,
        unique: true
    },
    isRequired: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: true
    }
}, {
    tableName: 'channels',
    timestamps: true
});


module.exports = Channel;
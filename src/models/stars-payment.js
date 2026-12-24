'use strict';

const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const StarsPayment = sequelize.define('StarsPayment', {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    payload: { type: DataTypes.STRING(128), allowNull: false, unique: true },
    ownerTelegramId: { type: DataTypes.BIGINT, allowNull: false },
    packId: { type: DataTypes.STRING(32), allowNull: false },
    stars: { type: DataTypes.INTEGER, allowNull: false },
    tokens: { type: DataTypes.INTEGER, allowNull: false },
    currency: { type: DataTypes.STRING(3), allowNull: false, defaultValue: 'XTR' },
    status: { type: DataTypes.STRING(24), allowNull: false, defaultValue: 'pending' },
    telegramPaymentChargeId: { type: DataTypes.STRING(255), allowNull: true, unique: true },
    paidAt: { type: DataTypes.DATE, allowNull: true },
    expiresAt: { type: DataTypes.DATE, allowNull: false }
}, {
    tableName: 'stars_payments',
    timestamps: true,
    indexes: [{ fields: ['ownerTelegramId', 'createdAt'] }]
});

module.exports = StarsPayment;

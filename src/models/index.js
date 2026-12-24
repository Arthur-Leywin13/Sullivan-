const sequelize = require('../database');
const User = require('./user');
const Channel = require('./channel');
const Referral = require('./referral');
const ConnectedChannel = require('./connected-channel');
const ScheduledPost = require('./scheduled-post');
const StarsPayment = require('./stars-payment');


module.exports = {
    sequelize,
    User,
    Channel,
    Referral,
    ConnectedChannel,
    ScheduledPost,
    StarsPayment
};
